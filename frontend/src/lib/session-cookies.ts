import "server-only";

import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { isEmailActionFlow } from "@/lib/auth-contract";

export type SessionTokens = {
  accessToken: string;
  refreshToken: string;
};

const ACCESS_MAX_AGE = 15 * 60;
const REFRESH_MAX_AGE = 7 * 24 * 60 * 60;
const LOOPBACK_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);
const emailTokenPattern = /^[a-f0-9]{64}$/;

export type EmailAction = "verify-email" | "reset-password";

const emailActionMaxAge: Record<EmailAction, number> = {
  "verify-email": 30 * 60,
  "reset-password": 15 * 60,
};

export function frontendOrigin() {
  let url: URL;

  try {
    url = new URL(process.env.FRONTEND_URL ?? "http://localhost:5173");
  } catch {
    throw new Error("FRONTEND_URL must be a valid origin.");
  }

  const usesHttps = url.protocol === "https:";
  const isLocalHttp = url.protocol === "http:" && LOOPBACK_HOSTNAMES.has(url.hostname);

  if (
    (!usesHttps && !isLocalHttp) ||
    url.username || url.password ||
    url.pathname !== "/" || url.search || url.hash
  ) {
    throw new Error("FRONTEND_URL must be an HTTPS origin or a loopback development origin.");
  }

  return url;
}

function sessionCookiePolicy() {
  const secure = frontendOrigin().protocol === "https:";
  const prefix = secure ? "__Host-" : "";

  return {
    access: `${prefix}skyreserve-access`,
    refresh: `${prefix}skyreserve-refresh`,
    deadline: `${prefix}skyreserve-session-deadline`,
    options: { httpOnly: true, secure, sameSite: "lax" as const, path: "/" },
  };
}

function emailCookie(action: EmailAction) {
  const { options } = sessionCookiePolicy();
  const prefix = options.secure ? "__Host-" : "";
  return { name: `${prefix}skyreserve-${action}`, options };
}

export function hasTrustedSessionOrigin(request: Request) {
  return request.headers.get("origin") === frontendOrigin().origin;
}

export async function readSessionCookies() {
  const { access, refresh, deadline } = sessionCookiePolicy();
  const store = await cookies();
  const refreshDeadline = Number(store.get(deadline)?.value);

  return {
    accessToken: store.get(access)?.value,
    refreshToken: store.get(refresh)?.value,
    refreshDeadline: Number.isSafeInteger(refreshDeadline) ? refreshDeadline : undefined,
  };
}

export async function setSessionCookies(tokens: SessionTokens, refreshDeadline?: number) {
  const { access, refresh, deadline, options } = sessionCookiePolicy();
  const store = await cookies();
  const now = Math.floor(Date.now() / 1000);
  const expiresAt = Math.min(refreshDeadline ?? now + REFRESH_MAX_AGE, now + REFRESH_MAX_AGE);
  const remaining = Math.max(0, expiresAt - now);

  store.set(access, tokens.accessToken, { ...options, maxAge: Math.min(remaining, ACCESS_MAX_AGE) });
  store.set(refresh, tokens.refreshToken, { ...options, maxAge: remaining });
  store.set(deadline, String(expiresAt), { ...options, maxAge: remaining });
}

export async function clearSessionCookies() {
  const { access, refresh, deadline, options } = sessionCookiePolicy();
  const store = await cookies();

  for (const name of [access, refresh, deadline]) {
    store.set(name, "", { ...options, maxAge: 0 });
  }
}

export function stageEmailActionCookie(response: NextResponse, action: EmailAction, token: string, flow: string) {
  if (!isEmailActionFlow(flow) || !emailTokenPattern.test(token)) return;

  const { name, options } = emailCookie(action);
  response.cookies.set(name, `${flow}.${token}`, { ...options, maxAge: emailActionMaxAge[action] });
}

export async function readEmailActionCookie(action: EmailAction, flow: string | null | undefined) {
  if (!isEmailActionFlow(flow)) return undefined;

  const { name } = emailCookie(action);
  const value = (await cookies()).get(name)?.value;
  if (!value?.startsWith(`${flow}.`)) return undefined;
  const token = value.slice(flow.length + 1);
  return emailTokenPattern.test(token) ? token : undefined;
}

export async function hasEmailActionCookie(action: EmailAction, flow: string | null | undefined) {
  return Boolean(await readEmailActionCookie(action, flow));
}

export async function clearEmailActionCookie(action: EmailAction) {
  const { name, options } = emailCookie(action);
  (await cookies()).set(name, "", { ...options, maxAge: 0 });
}
