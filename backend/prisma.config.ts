import dotenv from "dotenv";
import { defineConfig } from "prisma/config";

if (process.env.NODE_ENV !== "production") {
  dotenv.config({ quiet: true, debug: false });
}

export default defineConfig({
  schema: "prisma/schema.prisma",

  migrations: {
    path: "prisma/migrations",
  },

  datasource: {
    // Client generation can run before deployment credentials are available.
    url: process.env.DATABASE_URL,
  },
});
