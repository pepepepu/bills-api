ALTER TABLE "SupplyChecklist"
  ADD COLUMN IF NOT EXISTS "amount" DECIMAL(12,2),
  ADD COLUMN IF NOT EXISTS "spentAt" DATE,
  ADD COLUMN IF NOT EXISTS "needsDateReview" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "paidByMemberId" TEXT,
  ADD COLUMN IF NOT EXISTS "originalCategory" TEXT,
  ADD COLUMN IF NOT EXISTS "spendingCategory" TEXT;

UPDATE "SupplyChecklist" AS s
SET
  "originalCategory" = s."category",
  "spendingCategory" = CASE lower(translate(
      btrim(normalize(s."category", NFC)),
      'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ',
      'aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC'
    ))
    WHEN 'mercado' THEN 'Mercado'
    WHEN 'feira' THEN 'Mercado'
    WHEN 'acougue' THEN 'Mercado'
    WHEN 'padaria' THEN 'Mercado'
    WHEN 'bebidas' THEN 'Mercado'
    WHEN 'farmacia' THEN 'Saúde'
    WHEN 'casa' THEN 'Casa'
    WHEN 'limpeza' THEN 'Casa'
    WHEN 'higiene' THEN 'Pessoal'
    WHEN 'pets' THEN 'Pets'
    ELSE 'Outros'
  END,
  "amount" = CASE WHEN s."isPurchased" THEN COALESCE(
    CASE WHEN s."actualCost" > 0 AND s."actualCost" <> 'NaN' THEN s."actualCost" END,
    CASE WHEN s."estimatedCost" > 0 AND s."estimatedCost" <> 'NaN' THEN s."estimatedCost" END,
    0
  ) END,
  "spentAt" = CASE WHEN s."isPurchased" THEN
    (s."purchasedAt" AT TIME ZONE 'UTC' AT TIME ZONE 'America/Sao_Paulo')::date
  END,
  "needsDateReview" = s."isPurchased"
    AND s."purchasedAt" IS NOT DISTINCT FROM TIMESTAMP '2026-12-23 10:44:00',
  "paidByMemberId" = CASE
    WHEN NOT s."isPurchased" THEN NULL
    WHEN s."paymentMethod" = 'card' AND s."creditCardId" IS NOT NULL THEN (
      SELECT c."memberId" FROM "CreditCard" AS c WHERE c."id" = s."creditCardId"
    )
    WHEN NOT s."isShared" THEN s."ownerMemberId"
  END
WHERE s."originalCategory" IS NULL;

CREATE INDEX IF NOT EXISTS "SupplyChecklist_houseId_spentAt_idx" ON "SupplyChecklist"("houseId", "spentAt");

ALTER TABLE "SupplyChecklist" DROP CONSTRAINT IF EXISTS "SupplyChecklist_paidByMemberId_fkey";

ALTER TABLE "SupplyChecklist" ADD CONSTRAINT "SupplyChecklist_paidByMemberId_fkey" FOREIGN KEY ("paidByMemberId") REFERENCES "Member"("id") ON DELETE SET NULL ON UPDATE CASCADE;
