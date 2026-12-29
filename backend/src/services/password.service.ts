import bcrypt from "bcryptjs";
import { prisma } from "../config/database";
import {
  generateRefreshToken,
  hashToken
} from "../utils/token";
import { sendPasswordResetEmail } from "./mail.service";

export async function forgotPassword(email: string) {
  const user = await prisma.user.findUnique({
    where: { email }
  });

  if (!user) {
    return;
  }

  const token = generateRefreshToken();
  const tokenHash = hashToken(token);

  const expiresAt = new Date(
    Date.now() + 15 * 60 * 1000
  );

  await prisma.passwordResetToken.upsert({
    where: {
      userId: user.id
    },
    update: {
      tokenHash,
      expiresAt,
      createdAt: new Date()
    },
    create: {
      userId: user.id,
      tokenHash,
      expiresAt
    }
  });

  await sendPasswordResetEmail(user.email, token);
}

export async function resetPassword(
  token: string,
  newPassword: string
) {
  const tokenHash = hashToken(token);

  const resetToken =
    await prisma.passwordResetToken.findUnique({
      where: { tokenHash }
    });

  if (
    !resetToken ||
    resetToken.expiresAt <= new Date()
  ) {
    return false;
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);

  return prisma.$transaction(async (tx) => {
    const consumed =
      await tx.passwordResetToken.deleteMany({
        where: {
          id: resetToken.id,
          tokenHash,
          expiresAt: { gt: new Date() }
        }
      });

    if (consumed.count !== 1) {
      return false;
    }

    await tx.user.update({
      where: {
        id: resetToken.userId
      },
      data: {
        passwordHash
      }
    });

    await tx.session.updateMany({
      where: {
        userId: resetToken.userId,
        revokedAt: null
      },
      data: {
        revokedAt: new Date()
      }
    });

    return true;
  });
}
