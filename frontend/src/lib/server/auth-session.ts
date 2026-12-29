import "server-only";

import { createHash } from "node:crypto";
import { cache } from "react";
import type { SessionUser } from "@/lib/auth-contract";
import { readSessionCookies, type SessionTokens } from "@/lib/session-cookies";
import { requestAuthBackend, tokenResponse, userResponse, type AuthBackendResponse } from "./auth-backend";

export type AuthSession =
  | { status: "authenticated"; user: SessionUser }
  | { status: "anonymous" | "refresh-required" | "unavailable" };

export async function inspectAccessToken(accessToken: string) {
  const response = await requestAuthBackend("me", { accessToken });
  const result = userResponse.safeParse(response.payload);
  return result.success ? { status: 200, user: result.data.user } : { status: response.status === 200 ? 502 : response.status };
}

export const readAuthSession = cache(async (): Promise<AuthSession> => {
  const { accessToken, refreshToken } = await readSessionCookies();

  if (!accessToken) return { status: refreshToken ? "refresh-required" : "anonymous" };

  const result = await inspectAccessToken(accessToken);
  if ("user" in result && result.user) return { status: "authenticated", user: result.user };
  if (result.status === 401) return { status: refreshToken ? "refresh-required" : "anonymous" };
  return { status: "unavailable" };
});

type Rotation =
  | { tokens: SessionTokens }
  | { response: AuthBackendResponse };

const rotating = new Map<string, Promise<Rotation>>();
const recentRotations = new Set<string>();

async function rotate(refreshToken: string, key: string): Promise<Rotation> {
  try {
    const response = await requestAuthBackend("refresh", { body: { refreshToken } });
    const result = tokenResponse.safeParse(response.payload);
    if (!result.success) return { response: response.status === 200 ? { status: 502 } : response };

    // Keep only an old-token marker after rotation. Later requests must use the new cookie.
    recentRotations.add(key);
    setTimeout(() => recentRotations.delete(key), 5_000).unref();
    const { accessToken, refreshToken: nextRefreshToken } = result.data;
    return { tokens: { accessToken, refreshToken: nextRefreshToken } };
  } finally {
    rotating.delete(key);
  }
}

export function refreshSession(refreshToken: string): Promise<Rotation> {
  if (!/^[a-f0-9]{64}$/.test(refreshToken)) return Promise.resolve({ response: { status: 401 } });

  const key = createHash("sha256").update(refreshToken).digest("hex");
  const existing = rotating.get(key);
  if (existing) {
    // Only the rotation winner receives successor credentials, even if two clients
    // submit the same predecessor before the backend has consumed it.
    return existing.then(result => "response" in result ? result : { response: { status: 409 } });
  }
  if (recentRotations.has(key)) return Promise.resolve({ response: { status: 409 } });

  const request = rotate(refreshToken, key);
  rotating.set(key, request);
  return request;
}
