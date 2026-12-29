import { randomBytes, createHash } from "node:crypto";

export function generateRefreshToken() {
  return randomBytes(32).toString("hex");
}

export function hashToken(token: string) {
  return createHash("sha256")
    .update(token)
    .digest("hex");
}

export function getRefreshTokenExpiry() {
  return new Date(
    Date.now() + 7 * 24 * 60 * 60 * 1000
  );
}
