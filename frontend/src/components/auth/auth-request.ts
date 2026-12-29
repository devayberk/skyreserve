import { withBrowserSessionLock } from "@/lib/client-auth";

type AuthAction =
  | "login"
  | "register"
  | "forgot-password"
  | "reset-password"
  | "verify-email"
  | "resend-verification"
  | "change-password";

type AuthResponse =
  | { success: true; message?: string; verificationEmailSent?: boolean }
  | { success: false; message: string; code?: string };

const UNAVAILABLE = "SkyReserve is temporarily unavailable. Please try again.";
const SESSION_ACTIONS = new Set<AuthAction>(["login", "reset-password", "change-password", "resend-verification"]);

export async function sendAuthRequest(
  action: AuthAction,
  body: Record<string, string> = {},
): Promise<AuthResponse> {
  async function request(): Promise<AuthResponse> {
    const response = await fetch(`/api/auth/${action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      cache: "no-store",
      body: JSON.stringify(body),
    });
    const result = await response.json() as Record<string, unknown>;
    const message = typeof result.message === "string" ? result.message : undefined;

    if (response.ok && result.success === true) {
      return {
        success: true,
        message,
        verificationEmailSent: typeof result.verificationEmailSent === "boolean"
          ? result.verificationEmailSent
          : undefined,
      };
    }

    return {
      success: false,
      message: message ?? UNAVAILABLE,
      code: typeof result.code === "string" ? result.code : undefined,
    };
  }

  try {
    return await (SESSION_ACTIONS.has(action) ? withBrowserSessionLock(request) : request());
  } catch {
    return { success: false, message: UNAVAILABLE };
  }
}

