import { prisma } from "../config/database";
import { messageSender, transporter } from "../config/mail";
import {
  generateRefreshToken,
  hashToken
} from "../utils/token";

export async function sendVerificationEmail(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId }
  });

  if (!user || user.emailVerifiedAt) {
    return;
  }

  const token = generateRefreshToken();

  const tokenHash = hashToken(token);

  const expiresAt = new Date(
    Date.now() + 30 * 60 * 1000
  );

  await prisma.emailVerificationToken.upsert({
    where: { userId },

    update: {
      tokenHash,
      expiresAt,
      createdAt: new Date()
    },

    create: {
      userId,
      tokenHash,
      expiresAt
    }
  });

  const verificationUrl = new URL(
    "/verify-email",
    process.env.FRONTEND_URL || "http://localhost:5173"
  );

  verificationUrl.searchParams.set("token", token);

  await transporter.sendMail({
    from: messageSender,
    to: user.email,
    subject: "Verify your SkyReserve email",

    text: `Welcome to SkyReserve!

Verify your email:
${verificationUrl.toString()}

This link expires in 30 minutes.`,

    html: `
      <div style="font-family:Arial;max-width:600px;margin:auto;padding:30px;">
        <h1 style="color:#2563eb;">SkyReserve</h1>
        <p>Your journey starts here.</p>
        <hr>
        <h2>Verify your email address</h2>
        <p>Welcome to SkyReserve!</p>
        <p>Please verify your email address.</p>
        <a href="${verificationUrl.toString()}"
           style="background:#2563eb;color:white;padding:14px 24px;text-decoration:none;border-radius:8px;">
          Verify Email
        </a>
        <p>This link expires in 30 minutes.</p>
        <hr>
        <small>SkyReserve Flight Reservation System</small>
      </div>
    `
  });
}

export async function verifyEmail(token: string) {
  const tokenHash = hashToken(token);

  const verification =
    await prisma.emailVerificationToken.findUnique({
      where: { tokenHash }
    });

  if (!verification || verification.expiresAt <= new Date()) {
    return false;
  }

  return prisma.$transaction(async (tx) => {
    const consumed =
      await tx.emailVerificationToken.deleteMany({
        where: {
          id: verification.id,
          tokenHash,
          expiresAt: { gt: new Date() }
        }
      });

    if (consumed.count !== 1) {
      return false;
    }

    await tx.user.update({
      where: {
        id: verification.userId
      },
      data: {
        emailVerifiedAt: new Date()
      }
    });

    return true;
  });
}
