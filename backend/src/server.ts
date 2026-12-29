import { productionEnvironment } from "./config/production";
import express from "express";
import docsRoutes from "./routes/docs.routes";
import helmet from "helmet";
import { prisma } from "./config/database";
import { transporter } from "./config/mail";
import authRoutes from "./routes/auth.routes";
import catalogRoutes from "./routes/catalog.routes";
import flightRoutes from "./routes/flight.routes";
import reservationRoutes from "./routes/reservation.routes";
import adminRoutes from "./routes/admin.routes";
import { identifyTrustedProxyClient } from "./middlewares/trusted-proxy.middleware";
import { handleHttpError, logRequest } from "./middlewares/http-logging.middleware";
import { startRateLimitCleanup } from "./services/rate-limit.service";
import { logger } from "./utils/logger";

const app = express();

app.set("trust proxy", false);
app.use(logRequest);
app.use(helmet({
  strictTransportSecurity: false,
  referrerPolicy: { policy: "no-referrer" },
  frameguard: { action: "deny" },
  contentSecurityPolicy: { directives: { frameAncestors: ["'none'"] } }
}));
app.use(identifyTrustedProxyClient);
app.use(express.json({ limit: "100kb" }));

const PORT = productionEnvironment?.port ?? Number(process.env.PORT || 3000);
let shuttingDown = false;

app.get("/", (_req, res) => {
  res.json({
    project: "SkyReserve",
    description: "Flight Reservation System",
    version: "1.0.0",
    status: "running"
  });
});

app.get("/api/live", (_req, res) => {
  res.set("Cache-Control", "no-store").json({ status: "ok" });
});

app.get(["/api/ready", "/api/health"], async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (shuttingDown) {
    res.status(503).json({ status: "unavailable" });
    return;
  }
  try {
    if (!productionEnvironment && req.path === "/api/health") {
      const registeredUsers = await prisma.user.count();
      res.json({ status: "ok", database: "connected", registeredUsers });
      return;
    }
    // Check that the server can read its application schema using its own database role.
    await prisma.$queryRaw`
      SELECT EXISTS(SELECT 1 FROM "User"), EXISTS(SELECT 1 FROM "RateLimitBucket")
    `;
    res.json({ status: "ok" });
  } catch {
    res.status(503).json({ status: "error", database: "disconnected" });
  }
});

app.use("/api/auth", authRoutes);
app.use("/api", catalogRoutes);
app.use("/api/flights", flightRoutes);
app.use("/api/reservations", reservationRoutes);
app.use("/api/admin", adminRoutes);

if (process.env.NODE_ENV === "development") {
  app.use("/api", docsRoutes);
}

app.use(handleHttpError);

let stopCleanup: (() => void) | undefined;
const server = app.listen(PORT, "0.0.0.0", () => {
  stopCleanup = startRateLimitCleanup();
  logger.info("api.started");
});

async function closeResources() {
  transporter.close();
  await prisma.$disconnect();
}

function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info("api.stopping");
  stopCleanup?.();

  const deadline = setTimeout(() => {
    logger.error("api.shutdown_failed");
    server.closeAllConnections();
    process.exit(1);
  }, 30_000);
  deadline.unref();

  server.close(() => {
    void closeResources().catch(() => {
      logger.error("api.shutdown_failed");
      process.exitCode = 1;
    }).finally(() => clearTimeout(deadline));
  });
}

server.once("error", () => {
  logger.error("api.listen_failed");
  process.exitCode = 1;
  shutdown();
});

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
