import bcrypt from "bcryptjs";
import { prisma } from "../config/database";

export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string
) {
  const user = await prisma.user.findUnique({
    where: { id: userId }
  });

  if (!user) {
    return false;
  }

  const isPasswordValid = await bcrypt.compare(
    currentPassword,
    user.passwordHash
  );

  if (!isPasswordValid) {
    return false;
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);

  return prisma.$transaction(async (tx) => {
    const updated = await tx.user.updateMany({
      where: {
        id: userId,
        passwordHash: user.passwordHash
      },
      data: {
        passwordHash
      }
    });

    if (updated.count !== 1) {
      return false;
    }

    await tx.session.updateMany({
      where: {
        userId,
        revokedAt: null
      },
      data: {
        revokedAt: new Date()
      }
    });

    await tx.passwordResetToken.deleteMany({
      where: { userId }
    });

    return true;
  });
}
