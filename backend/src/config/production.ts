import { readFileSync } from "node:fs";
import { isIP } from "node:net";
import { createSecureContext } from "node:tls";

function invalid(name: string): never {
  throw new Error(`Missing or invalid production configuration: ${name}`);
}

function required(name: string) {
  const value = process.env[name];
  if (!value?.trim()) return invalid(name);
  return value;
}

function readUrl(name: string) {
  const value = required(name);
  try {
    return new URL(value);
  } catch {
    return invalid(name);
  }
}

function readPort(name: string, fallback?: number) {
  const value = process.env[name];
  if (!value && fallback !== undefined) return fallback;
  if (!value || !/^[0-9]{1,5}$/.test(value) || Number(value) < 1 || Number(value) > 65_535) {
    return invalid(name);
  }
  return Number(value);
}

function readSmtpCa() {
  const filename = process.env.SMTP_CA_FILE;
  if (!filename) return undefined;
  try {
    const ca = readFileSync(filename);
    createSecureContext({ ca });
    return ca;
  } catch {
    return invalid("SMTP_CA_FILE");
  }
}

function loadProductionEnvironment() {
  const database = readUrl("DATABASE_URL");
  if (!["postgresql:", "postgres:"].includes(database.protocol) ||
      !database.hostname || !database.username || !database.password || !database.pathname.slice(1)) {
    return invalid("DATABASE_URL");
  }
  if (required("JWT_ACCESS_SECRET").length < 64) return invalid("JWT_ACCESS_SECRET");
  if (!/^[a-f0-9]{64}$/.test(required("SKYRESERVE_BFF_KEY"))) return invalid("SKYRESERVE_BFF_KEY");

  const frontend = readUrl("FRONTEND_URL");
  if (frontend.protocol !== "https:" || frontend.username || frontend.password ||
      frontend.pathname !== "/" || frontend.search || frontend.hash) {
    return invalid("FRONTEND_URL");
  }

  const host = required("SMTP_HOST");
  if ((!isIP(host) && !/^[a-z0-9]+(?:[a-z0-9.-]*[a-z0-9])?$/i.test(host)) ||
      /(?:^|\.)(?:mailpit|localhost)(?:\.|$)/i.test(host) || /^(?:127\.|::1$)/.test(host)) {
    return invalid("SMTP_HOST");
  }
  const tlsMode = required("SMTP_TLS_MODE");
  if (tlsMode !== "implicit" && tlsMode !== "starttls") return invalid("SMTP_TLS_MODE");
  const from = required("SMTP_FROM");
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(from)) return invalid("SMTP_FROM");

  return {
    port: readPort("PORT", 3000),
    smtp: {
      host,
      port: readPort("SMTP_PORT"),
      tlsMode,
      auth: { user: required("SMTP_USER"), pass: required("SMTP_PASSWORD") },
      from,
      ca: readSmtpCa()
    }
  };
}

export const productionEnvironment = process.env.NODE_ENV === "production"
  ? loadProductionEnvironment()
  : undefined;
