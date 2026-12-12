import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "node prisma/seed.mjs",
  },
  // Read directly (not env()) so `prisma generate` works in builds that have no database URL.
  datasource: {
    url: process.env.DATABASE_URL,
  },
});
