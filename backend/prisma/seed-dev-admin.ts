import bcrypt from "bcryptjs";
import { prisma } from "../src/config/database";
import { logger } from "../src/utils/logger";

async function main() {
  if (process.env.NODE_ENV !== "development") {
    throw new Error("This script is for development only");
  }

  const password = process.env.DEV_ADMIN_PASSWORD;

  if (!password || password.length < 24 || bcrypt.truncates(password)) {
    throw new Error("Invalid development admin password");
  }

  const passwordHash = await bcrypt.hash(password, 12);

  await prisma.$transaction(async (tx) => {
    const user = await tx.user.upsert({
      where: {
        email: "admin@skyreserve.example"
      },
      update: {
        role: "ADMIN",
        passwordHash,
        emailVerifiedAt: new Date()
      },
      create: {
        firstName: "SkyReserve",
        lastName: "Admin",
        email: "admin@skyreserve.example",
        passwordHash,
        role: "ADMIN",
        emailVerifiedAt: new Date()
      }
    });

    await tx.session.updateMany({
      where: {
        userId: user.id,
        revokedAt: null
      },
      data: {
        revokedAt: new Date()
      }
    });
  });

  logger.info("seed.admin_ready");
}

main()
  .finally(async () => {
    await prisma.$disconnect();
  })
  .catch(() => {
    logger.error("seed.admin_failed");
    process.exitCode = 1;
  });
