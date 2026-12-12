import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

function createClient() {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
  return new PrismaClient({ adapter });
}

const globalForPrisma = globalThis;

export const prisma = globalForPrisma.__shasthoPrisma ?? createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.__shasthoPrisma = prisma;
