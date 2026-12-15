import { Prisma, PrismaClient } from "@prisma/client";
import { env } from "../config/env.js";

/**
 * O Neon gratuito desliga o banco depois de 5 min parado e leva alguns
 * segundos para acordar. O padrão do Prisma (5 s para conectar) às vezes não
 * basta, e a requisição falhava com P1001. Aqui damos mais tempo, sem mexer na
 * variável DATABASE_URL do Render (se ela já tiver connect_timeout, vale ela).
 */
function databaseUrl() {
  const url = new URL(env.DATABASE_URL);
  if (!url.searchParams.has("connect_timeout")) {
    url.searchParams.set("connect_timeout", "15");
  }
  return url.toString();
}

/**
 * Erros em que a consulta nem chegou ao banco, então repetir é seguro:
 * P1001 (não conectou) e P2024 (esperou demais por uma conexão livre).
 */
const RETRYABLE = new Set(["P1001", "P2024"]);
const MAX_RETRIES = 2;

function errorCode(error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) return error.code;
  // Na primeira conexão o Prisma lança este erro, às vezes sem código:
  // também é "não conectou", então conta como P1001.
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
            // Banco acordando: espera um pouco e tenta de novo.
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
