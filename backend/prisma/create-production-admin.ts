import bcrypt from "bcryptjs";
import { registerSchema } from "../src/validators/auth.validator";
import { OperatorInputError, reportOperatorFailure, requireProduction } from "./production-command";

async function readPassword() {
  const message = "Provide a 24-to-72-byte password on a single line through stdin.";
  if (process.stdin.isTTY) throw new OperatorInputError(message);

  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of process.stdin) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    bytes += buffer.length;
    if (bytes > 74) throw new OperatorInputError(message);
    chunks.push(buffer);
  }

  let password: string;
  try {
    password = new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)).replace(/\r?\n$/, "");
  } catch {
    throw new OperatorInputError(message);
  }
  if ([...password].length < 24 || bcrypt.truncates(password) || /[\r\n\0]/.test(password)) {
    throw new OperatorInputError(message);
  }
  return password;
}

async function main() {
  requireProduction();
  const args = process.argv.slice(2);
  if (args.length !== 3) {
    throw new OperatorInputError("Usage: create-production-admin EMAIL FIRST_NAME LAST_NAME");
  }

  const [email, firstName, lastName] = args;
  const validation = registerSchema.safeParse({ email, firstName, lastName, password: await readPassword() });
  if (!validation.success) {
    throw new OperatorInputError("Provide a valid email address and names of 2 to 50 characters.");
  }

  const { password, ...identity } = validation.data;
  const { prisma } = await import("../src/config/database");
  const accountExists = new OperatorInputError("An account with this email already exists.");
  try {
    const existing = await prisma.user.findFirst({
      where: { email: { equals: identity.email, mode: "insensitive" } },
      select: { id: true }
    });
    if (existing) throw accountExists;

    const result = await prisma.user.createMany({
      data: {
        ...identity,
        passwordHash: await bcrypt.hash(password, 12),
        role: "ADMIN",
        emailVerifiedAt: new Date()
      },
      skipDuplicates: true
    });
    if (result.count !== 1) throw accountExists;

    console.log("Production administrator created.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(error => reportOperatorFailure(error, "Production administrator creation failed."));
