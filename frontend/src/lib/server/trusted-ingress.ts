import "server-only";

import { timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { headers as requestHeaders } from "next/headers";

const keyPattern = /^[a-f0-9]{64}$/;

export async function setTrustedClientHeaders(upstream: Headers) {
  const ingressKey = process.env.SKYRESERVE_INGRESS_KEY;
  const backendKey = process.env.SKYRESERVE_BFF_KEY;
  if (!ingressKey || !backendKey || !keyPattern.test(ingressKey) || !keyPattern.test(backendKey)) return;

  const headers = await requestHeaders();
  const suppliedKey = headers.get("X-SkyReserve-Ingress-Key");
  const clientAddress = headers.get("X-SkyReserve-Ingress-IP");
  if (
    !clientAddress || clientAddress.includes("%") || !isIP(clientAddress)
    || !suppliedKey || !keyPattern.test(suppliedKey)
    || !timingSafeEqual(Buffer.from(ingressKey, "hex"), Buffer.from(suppliedKey, "hex"))
  ) return;

  upstream.set("X-SkyReserve-BFF-IP", clientAddress);
  upstream.set("X-SkyReserve-BFF-Key", backendKey);
}

