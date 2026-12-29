import { prisma } from "../config/database";
import { generateAccessToken } from "../utils/jwt";
import { consumeRateLimit } from "./rate-limit.service";
import {
  generateRefreshToken,
  hashToken,
  getRefreshTokenExpiry
} from "../utils/token";

export async function createSession(
  userId: string,
  expectedPasswordHash: string
) {
  return prisma.$transaction(async tx => {
    const activeUser = await tx.user.updateMany({
      where: {
        id: userId,
        disabledAt: null,
        passwordHash: expectedPasswordHash
      },
      data: {
        lastLoginAt: new Date()
      }
    });

    if (activeUser.count !== 1) {
      return null;
    }

    const refreshToken = generateRefreshToken();

    const session = await tx.session.create({
      data: {
        userId,
        refreshTokenHash: hashToken(refreshToken),
        expiresAt: getRefreshTokenExpiry()
      }
    });

    return {
      accessToken: generateAccessToken(userId, session.id),
      refreshToken
    };
  });
}

export async function refreshSession(token: string) {
  const tokenHash = hashToken(token);

  const session = await prisma.session.findFirst({
    where: {
      refreshTokenHash: tokenHash,
      revokedAt: null,
      expiresAt: { gt: new Date() },
      user: { disabledAt: null }
    }
  });

  if (!session) {
    return null;
  }

  await consumeRateLimit("refresh:user", session.userId, 30);

  const newRefreshToken = generateRefreshToken();

  const updated = await prisma.session.updateMany({
    where: {
      id: session.id,
      refreshTokenHash: tokenHash,
      revokedAt: null,
      expiresAt: { gt: new Date() },
      user: { disabledAt: null }
    },
    data: {
      refreshTokenHash: hashToken(newRefreshToken)
    }
  });

  if (updated.count !== 1) {
    return null;
  }

  return {
    accessToken: generateAccessToken(
      session.userId,
      session.id
    ),
    refreshToken: newRefreshToken
  };
}

export async function revokeSession(sessionId: string) {
  await prisma.session.updateMany({
    where: {
      id: sessionId,
      revokedAt: null
    },
    data: {
      revokedAt: new Date()
    }
  });
}
