import bcrypt from "bcryptjs";
import { prisma } from "../config/database";
import { createSession } from "./session.service";

const dummyHash = bcrypt.hashSync(
  "not-a-real-user-password",
  12
);

export async function loginUser(
  email: string,
  password: string
) {
  const user = await prisma.user.findUnique({
    where: { email }
  });

  const isPasswordValid = await bcrypt.compare(
    password,
    user?.passwordHash ?? dummyHash
  );

  if (!user || !isPasswordValid || user.disabledAt) {
    return null;
  }

  const tokens = await createSession(
    user.id,
    user.passwordHash
  );

  if (!tokens) {
    return null;
  }

  return {
    ...tokens,
    user: {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      role: user.role,
      emailVerifiedAt: user.emailVerifiedAt
    }
  };
}
