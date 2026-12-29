import { randomUUID } from "node:crypto";
import type { ErrorRequestHandler, RequestHandler } from "express";
import { logger } from "../utils/logger";

const loggedMethods = new Set(["GET", "HEAD", "OPTIONS", "POST", "PATCH", "PUT", "DELETE"]);

export const logRequest: RequestHandler = (req, res, next) => {
  const startedAt = performance.now();
  const requestId = randomUUID();
  res.setHeader("X-Request-Id", requestId);

  res.once("finish", () => {
    // Express route templates are application code. The real URL can contain
    // verification/reset tokens, booking references or other private data.
    const route: unknown = req.route?.path;
    logger.response({
      requestId,
      method: loggedMethods.has(req.method) ? req.method : "OTHER",
      route: typeof route === "string" ? route : undefined,
      status: res.statusCode,
      durationMs: Math.round(performance.now() - startedAt)
    });
  });

  next();
};

const bodyErrors = new Map([
  ["entity.parse.failed", { status: 400, message: "Invalid JSON request body" }],
  ["request.size.invalid", { status: 400, message: "Invalid request body size" }],
  ["request.aborted", { status: 400, message: "Request interrupted" }],
  ["entity.too.large", { status: 413, message: "Request body is too large" }],
  ["charset.unsupported", { status: 415, message: "Unsupported request character encoding" }],
  ["encoding.unsupported", { status: 415, message: "Unsupported request body encoding" }]
]);

export const handleHttpError: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  if (res.destroyed) return;

  if (res.headersSent) {
    logger.error("http.response_incomplete");
    res.destroy();
    return;
  }

  const type = error && typeof error === "object" && "type" in error ? error.type : undefined;
  const bodyError = typeof type === "string" ? bodyErrors.get(type) : undefined;
  res.setHeader("Cache-Control", "no-store");

  if (bodyError || error instanceof URIError) {
    const { status, message } = bodyError ?? { status: 400, message: "Invalid request URL" };
    res.status(status).json({ success: false, message });
    return;
  }

  logger.error("http.handler_failed");
  res.status(500).json({ success: false, message: "Internal server error" });
};
