import { prisma } from "./prisma.js";

export type Transaction = Parameters<
  Parameters<typeof prisma.$transaction>[0]
>[0];

export type Database = typeof prisma | Transaction;

export const inTransaction = <T>(run: (tx: Transaction) => Promise<T>) =>
  prisma.$transaction(run, { maxWait: 10_000, timeout: 20_000 });

export const lockSupply = (tx: Transaction, houseId: string, id: string) =>
  tx.$queryRaw`SELECT "id" FROM "SupplyChecklist" WHERE "id" = ${id} AND "houseId" = ${houseId} FOR UPDATE`;

export async function lockCards(
  tx: Transaction,
  houseId: string,
  ids: (string | null | undefined)[],
) {
  const unique = [...new Set(ids.filter((id): id is string => !!id))].sort();
  for (const id of unique) {
    await tx.$queryRaw`SELECT "id" FROM "CreditCard" WHERE "id" = ${id} AND "houseId" = ${houseId} FOR NO KEY UPDATE`;
  }
}
