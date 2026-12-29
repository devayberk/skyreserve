import dotenv from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

if (process.env.NODE_ENV !== "production") {
  dotenv.config({ quiet: true, debug: false });
}

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is not defined");
}

const adapter = new PrismaPg({
  connectionString,
  ...(process.env.NODE_ENV === "production" && { connectionTimeoutMillis: 5_000 })
});

export const prisma = new PrismaClient({
  adapter,
  log: []
});
