import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { rateLimitMessage } from "@/lib/rate-limit";
import {
  loginResponse,
  messageResponse,
  registerResponse,
  requestAuthBackend,
  type AuthBackendResponse,
} from "@/lib/server/auth-backend";
import { inspectAccessToken, readAuthSession, refreshSession } from "@/lib/server/auth-session";
import {
  clearEmailActionCookie,
  clearSessionCookies,
  hasTrustedSessionOrigin,
  readEmailActionCookie,
  readSessionCookies,
  setSessionCookies,
  type EmailAction,
} from "@/lib/session-cookies";

type RouteContext = { params: Promise<{ action: string }> };
type ProtectedAction = "resend-verification" | "change-password" | "logout";

const MAX_BODY_BYTES = 4_096;
const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const passwordFits = (value: string) => new TextEncoder().encode(value).length <= 72;
const password = z.string().min(1).refine(passwordFits);
const newPassword = z.string().min(15).refine(passwordFits);
const credentials = z.object({ email, password });
const registration = z.object({
  email,
  firstName: z.string().trim().min(2).max(50),
  lastName: z.string().trim().min(2).max(50),
  password: newPassword,
});
const passwordChange = z.object({ currentPassword: password, newPassword })
  .refine((value) => value.currentPassword !== value.newPassword);

function json(body: object, status = 200, retryAfter?: number) {
  const headers = new Headers({
    "Cache-Control": "private, no-store",
    "Referrer-Policy": "no-referrer",
    Vary: "Cookie",
  });
  if (retryAfter !== undefined) headers.set("Retry-After", String(retryAfter));
  return NextResponse.json(body, { status, headers });
}

function failure(status: number, message: string, code?: string, retryAfter?: number) {
  return json({ success: false, message, ...(code && { code }) }, status, retryAfter);
}

function upstreamFailure(
  response: AuthBackendResponse,
  messages: Partial<Record<number, string>> = {},
) {
  if (response.status === 429) {
    return failure(429, rateLimitMessage("Too many attempts.", response.retryAfter), "RATE_LIMITED", response.retryAfter);
  }
  if (response.status === 401) {
    return failure(401, messages[401] ?? "Please sign in to continue.", "SESSION_REQUIRED");
  }
  if (response.status === 409) {
    return failure(409, messages[409] ?? "Your session was just renewed. Try again.", messages[409] ? undefined : "REFRESH_CONFLICT");
  }
  if (response.status === 400 && messages[400]) return failure(400, messages[400]);
  return failure(502, "The account service is temporarily unavailable. Please try again.", "UNAVAILABLE");
}

async function readBody(request: NextRequest): Promise<unknown> {
  const contentType = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (contentType !== "application/json" || !request.body) return undefined;
  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) return undefined;

  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let body = "";

  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return JSON.parse(body + decoder.decode()) as unknown;

      size += value.byteLength;
      if (size > MAX_BODY_BYTES) {
        await reader.cancel();
        return undefined;
      }
      body += decoder.decode(value, { stream: true });
    }
  } catch {
    return undefined;
  } finally {
    reader.releaseLock();
  }
}

async function login(request: NextRequest) {
  const input = credentials.safeParse(await readBody(request));
  if (!input.success) return failure(400, "Enter a valid email and password.");

  const response = await requestAuthBackend("login", { body: input.data });
  const result = loginResponse.safeParse(response.payload);
  if (!result.success) return upstreamFailure(response, { 401: "The email or password is incorrect." });

  const { user, accessToken, refreshToken } = result.data;
  await setSessionCookies({ accessToken, refreshToken });
  return json({ success: true, user, message: "You’re signed in." });
}

async function register(request: NextRequest) {
  const input = registration.safeParse(await readBody(request));
  if (!input.success) return failure(400, "Check your details and try again.");

  const response = await requestAuthBackend("register", { body: input.data });
  const result = registerResponse.safeParse(response.payload);
  if (!result.success) {
    return upstreamFailure(response, {
      400: "Check your details and try again.",
      409: "An account already uses this email. Sign in or reset your password.",
    });
  }
  return json({ ...result.data, message: "Your account has been created." }, 201);
}

async function forgotPassword(request: NextRequest) {
  const input = z.object({ email }).safeParse(await readBody(request));
  if (!input.success) return failure(400, "Enter a valid email address.");

  const response = await requestAuthBackend("forgot-password", { body: input.data });
  if (!messageResponse.safeParse(response.payload).success) return upstreamFailure(response);
  return json({ success: true, message: "If an account uses this email, a password reset link will arrive shortly." });
}

async function completeEmailAction(action: EmailAction, request: NextRequest) {
  const invalidLink = "This link is invalid, has expired, or has already been used. Request a new email to continue.";
  const rawBody = await readBody(request);
  const flow = z.object({ flow: z.string() }).safeParse(rawBody);
  const token = flow.success ? await readEmailActionCookie(action, flow.data.flow) : undefined;
  if (!token) return failure(400, invalidLink, "EMAIL_LINK_INVALID");

  let body: { token: string; newPassword?: string } = { token };
  if (action === "reset-password") {
    const input = z.object({ newPassword }).safeParse(rawBody);
    if (!input.success) return failure(400, "Choose a password that meets the requirements.");
    body = { token, newPassword: input.data.newPassword };
  }

  const response = await requestAuthBackend(action, { body });
  const success = messageResponse.safeParse(response.payload).success;
  if (success || response.status === 400) await clearEmailActionCookie(action);
  if (!success) {
    if (response.status === 400) return failure(400, invalidLink, "EMAIL_LINK_INVALID");
    return upstreamFailure(response);
  }

  if (action === "reset-password") {
    await clearSessionCookies();
    return json({ success: true, message: "Your password has been reset. Sign in with your new password." });
  }
  return json({ success: true, message: "Your email is verified." });
}

async function protectedRequest(action: ProtectedAction, body?: object) {
  const { accessToken, refreshToken, refreshDeadline } = await readSessionCookies();
  if (accessToken) {
    const response = await requestAuthBackend(action, { accessToken, body });
    if (response.status !== 401) return { response };
  }
  if (!refreshToken) return { response: { status: 401 } };

  const rotation = await refreshSession(refreshToken);
  if ("response" in rotation) return rotation;

  const response = await requestAuthBackend(action, { accessToken: rotation.tokens.accessToken, body });
  const invalidated = (action === "logout" || action === "change-password")
    && messageResponse.safeParse(response.payload).success;
  if (!invalidated && response.status !== 401) await setSessionCookies(rotation.tokens, refreshDeadline);
  return { response };
}

async function changePassword(request: NextRequest) {
  const input = passwordChange.safeParse(await readBody(request));
  if (!input.success) return failure(400, "Choose a different password that meets the requirements.");

  const { response } = await protectedRequest("change-password", input.data);
  if (!messageResponse.safeParse(response.payload).success) {
    return upstreamFailure(response, { 400: "The current password is incorrect or has recently changed." });
  }
  await clearSessionCookies();
  return json({ success: true, message: "Your password has been changed. Sign in with your new password." });
}

async function resendVerification() {
  const { response } = await protectedRequest("resend-verification");
  const result = messageResponse.safeParse(response.payload);
  if (!result.success) return upstreamFailure(response);
  const message = result.data.message === "Email is already verified"
    ? "Your email is already verified."
    : "A new verification email is on its way.";
  return json({ success: true, message });
}

async function refresh() {
  const { refreshToken, refreshDeadline } = await readSessionCookies();
  if (!refreshToken) return upstreamFailure({ status: 401 });

  const rotation = await refreshSession(refreshToken);
  // An earlier response can still be delivering the rotated cookies to this browser.
  // A rejected refresh must not overwrite or clear those newer cookies.
  if ("response" in rotation) return upstreamFailure(rotation.response);

  const result = await inspectAccessToken(rotation.tokens.accessToken);
  if (result.status !== 401) await setSessionCookies(rotation.tokens, refreshDeadline);
  if (!("user" in result) || !result.user) return upstreamFailure({ status: result.status });
  return json({ success: true, message: "Your session was renewed.", user: result.user });
}

async function logout() {
  const { response } = await protectedRequest("logout");
  if (response.status !== 401 && !messageResponse.safeParse(response.payload).success) {
    return upstreamFailure(response);
  }
  await clearSessionCookies();
  await clearEmailActionCookie("verify-email");
  await clearEmailActionCookie("reset-password");
  return json({ success: true, message: "You’re signed out." });
}

export async function GET(_request: NextRequest, context: RouteContext) {
  if ((await context.params).action !== "me") return failure(404, "Account endpoint not found.");

  const session = await readAuthSession();
  if (session.status === "authenticated") return json({ success: true, user: session.user });
  if (session.status === "unavailable") return upstreamFailure({ status: 502 });
  if (session.status === "refresh-required") {
    return failure(401, "Your session needs to be renewed.", "REFRESH_REQUIRED");
  }
  return upstreamFailure({ status: 401 });
}

export async function POST(request: NextRequest, context: RouteContext) {
  if (!hasTrustedSessionOrigin(request)) {
    return failure(403, "This request must come from the SkyReserve site.", "ORIGIN_DENIED");
  }

  switch ((await context.params).action) {
    case "login": return login(request);
    case "register": return register(request);
    case "forgot-password": return forgotPassword(request);
    case "reset-password": return completeEmailAction("reset-password", request);
    case "verify-email": return completeEmailAction("verify-email", request);
    case "resend-verification": return resendVerification();
    case "change-password": return changePassword(request);
    case "refresh": return refresh();
    case "logout": return logout();
    default: return failure(404, "Account endpoint not found.");
  }
}
