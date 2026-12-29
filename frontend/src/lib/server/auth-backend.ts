import "server-only";

import { z } from "zod";
import { readRetryAfter } from "@/lib/rate-limit";
import { setTrustedClientHeaders } from "./trusted-ingress";

export type AuthAction =
  | "register"
  | "login"
  | "me"
  | "refresh"
  | "logout"
  | "forgot-password"
  | "reset-password"
  | "verify-email"
  | "resend-verification"
  | "change-password";

export type AuthBackendResponse = {
  status: number;
  payload?: unknown;
  retryAfter?: number;
};

const userSchema = z.object({
  id: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  email: z.string(),
  role: z.enum(["USER", "ADMIN"]),
  emailVerifiedAt: z.iso.datetime().nullable().default(null),
  createdAt: z.iso.datetime().optional(),
});

export const userResponse = z.object({ success: z.literal(true), user: userSchema });
export const tokenResponse = z.object({
  success: z.literal(true),
  accessToken: z.string().regex(/^[\w-]+\.[\w-]+\.[\w-]+$/).max(4096),
  refreshToken: z.string().regex(/^[a-f0-9]{64}$/),
});
export const loginResponse = tokenResponse.extend({ user: userSchema });
export const registerResponse = userResponse.extend({ verificationEmailSent: z.boolean() });
export const messageResponse = z.object({ success: z.literal(true), message: z.string() });

export async function requestAuthBackend(
  action: AuthAction,
  options: { accessToken?: string; body?: object } = {},
): Promise<AuthBackendResponse> {
  try {
    const headers = new Headers({ Accept: "application/json" });
    if (action !== "me") await setTrustedClientHeaders(headers);
    if (options.accessToken) headers.set("Authorization", `Bearer ${options.accessToken}`);
    if (options.body) headers.set("Content-Type", "application/json");
    const url = new URL(`/api/auth/${action}`, process.env.BACKEND_API_URL ?? "http://backend:3000");

    const response = await fetch(url, {
      method: action === "me" ? "GET" : "POST",
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8_000),
    });

    return {
      status: response.status,
      payload: response.ok ? await response.json() : undefined,
      retryAfter: readRetryAfter(response),
    };
  } catch {
    return { status: 502 };
  }
}
