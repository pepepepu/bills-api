-- AlterTable
ALTER TABLE "SupplyChecklist" ADD COLUMN     "purchasedAt" TIMESTAMP(3);

-- Compras já marcadas: no cartão, elas só existem a partir de 23/12/2026.
UPDATE "SupplyChecklist" SET "purchasedAt" = '2026-12-23 10:44:00' WHERE "isPurchased" = true;
