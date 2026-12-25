import { Prisma, PrismaClient } from "@prisma/client";
import { env } from "../config/env.js";

function databaseUrl() {
  const url = new URL(env.DATABASE_URL);
  if (!url.searchParams.has("connect_timeout")) {
    url.searchParams.set("connect_timeout", "15");
  }
  return url.toString();
}

const RETRYABLE = new Set(["P1001", "P2024"]);
const MAX_RETRIES = 2;

function errorCode(error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) return error.code;
  if (error instanceof Prisma.PrismaClientInitializationError) {
    return error.errorCode ?? "P1001";
  }
  return undefined;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function createClient() {
  return new PrismaClient({
    log: ["error"],
    datasourceUrl: databaseUrl(),
    omit: {
      supplyChecklist: {
        amount: true,
        spentAt: true,
        needsDateReview: true,
        paidByMemberId: true,
        originalCategory: true,
        spendingCategory: true,
      },
    },
  }).$extends({
    query: {
      async $allOperations({ args, query }) {
        for (let attempt = 0; ; attempt++) {
          try {
            return await query(args);
          } catch (error) {
            const code = errorCode(error);
            if (attempt >= MAX_RETRIES || !code || !RETRYABLE.has(code)) {
              throw error;
            }
            await wait(1000 * (attempt + 1));
          }
        }
      },
    },
  });
}

type Client = ReturnType<typeof createClient>;

const globalForPrisma = global as unknown as { prisma?: Client };

export const prisma = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
