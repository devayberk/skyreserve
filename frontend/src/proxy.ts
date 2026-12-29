import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { frontendOrigin, stageEmailActionCookie } from "@/lib/session-cookies";

const privateResponse = "private, no-store, max-age=0";
const production = process.env.NODE_ENV === "production";

function documentPolicy(nonce: string, https: boolean) {
  const script = `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`;
  // Recharts and the seat layout use computed style attributes.
  const style = production ? `style-src 'self' 'nonce-${nonce}'` : "style-src 'self' 'unsafe-inline'";
  return [
    "default-src 'none'",
    production ? script : `${script} 'unsafe-eval'`,
    style,
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    production ? "connect-src 'self'" : "connect-src 'self' ws://localhost:* ws://127.0.0.1:* ws://[::1]:*",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(https ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

function emailActionRedirect(request: NextRequest, origin: URL) {
  const path = request.nextUrl.pathname;
  if (request.method !== "GET" || (path !== "/verify-email" && path !== "/reset-password")) return;

  const tokens = request.nextUrl.searchParams.getAll("token");
  if (tokens.length === 0) return;

  const action = path === "/verify-email" ? "verify-email" : "reset-password";
  const [token] = tokens;
  const valid = tokens.length === 1 && /^[a-f0-9]{64}$/.test(token);
  const flow = valid ? crypto.randomUUID() : "invalid";
  const destination = new URL(path, origin);
  destination.searchParams.set("link", flow);
  const response = NextResponse.redirect(destination, {
    status: 303,
    headers: {
      "Cache-Control": privateResponse,
      "Referrer-Policy": "no-referrer",
    },
  });

  if (valid) stageEmailActionCookie(response, action, token, flow);
  return response;
}

export function proxy(request: NextRequest) {
  const origin = frontendOrigin();
  const https = production && origin.protocol === "https:";
  const path = request.nextUrl.pathname;
  const api = path === "/api" || path.startsWith("/api/");
  let response: NextResponse;
  if (api) {
    response = NextResponse.next();
    response.headers.set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
  } else {
    const nonce = randomBytes(16).toString("base64");
    const policy = documentPolicy(nonce, https);
    const requestHeaders = new Headers(request.headers);
    // Next extracts the script nonce from this request-side policy when rendering.
    requestHeaders.set("Content-Security-Policy", policy);
    response = emailActionRedirect(request, origin) ?? NextResponse.next({ request: { headers: requestHeaders } });
    response.headers.set("Content-Security-Policy", policy);
    response.headers.set("Cache-Control", privateResponse);
  }

  if (https) response.headers.set("Strict-Transport-Security", "max-age=31536000");
  return response;
}

export const config = {
  matcher: ["/((?!_next(?:/|$)|.*\\.(?:css|gif|ico|jpe?g|js|map|png|svg|webp|woff2?)$).*)"],
};
