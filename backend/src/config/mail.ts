import nodemailer from "nodemailer";
import { productionEnvironment } from "./production";

const productionSmtp = productionEnvironment?.smtp;

export const messageSender = {
  name: "SkyReserve",
  address: productionSmtp?.from ?? "no-reply@skyreserve.example"
};

export const transporter = nodemailer.createTransport({
  ...(productionSmtp ? {
    host: productionSmtp.host,
    port: productionSmtp.port,
    secure: productionSmtp.tlsMode === "implicit",
    requireTLS: productionSmtp.tlsMode === "starttls",
    forceAuth: true,
    auth: productionSmtp.auth,
    tls: {
      rejectUnauthorized: true,
      minVersion: "TLSv1.2" as const,
      ca: productionSmtp.ca
    }
  } : {
    host: process.env.SMTP_HOST || "mailpit",
    port: Number(process.env.SMTP_PORT || 1025),
    secure: false
  }),
  logger: false,
  debug: false,
  connectionTimeout: 5000,
  socketTimeout: 10000
});
