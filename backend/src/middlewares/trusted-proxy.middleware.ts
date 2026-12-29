import { timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import type { RequestHandler } from "express";

const proxyKey = process.env.SKYRESERVE_BFF_KEY;
const keyPattern = /^[a-f0-9]{64}$/;
const expectedKey = proxyKey && keyPattern.test(proxyKey)
  ? Buffer.from(proxyKey, "hex")
  : undefined;

export const identifyTrustedProxyClient: RequestHandler = (req, res, next) => {
  const clientAddress = req.get("X-SkyReserve-BFF-IP");
  const suppliedKey = req.get("X-SkyReserve-BFF-Key");
  if (
    expectedKey && suppliedKey && keyPattern.test(suppliedKey)
    && clientAddress && !clientAddress.includes("%") && isIP(clientAddress)
    && timingSafeEqual(expectedKey, Buffer.from(suppliedKey, "hex"))
  ) {
    res.locals.rateLimitAddress = clientAddress;
  }
  next();
};
