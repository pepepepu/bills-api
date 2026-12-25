UPDATE "SupplyChecklist"
SET "amount" = CASE
  WHEN "actualCost" > 0 AND "actualCost" <> 'NaN' THEN "actualCost"
  ELSE "estimatedCost"
END
WHERE NOT "isPurchased"
  AND "amount" IS NULL
  AND (
    ("actualCost" > 0 AND "actualCost" <> 'NaN')
    OR ("estimatedCost" > 0 AND "estimatedCost" <> 'NaN')
  );

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "SupplyChecklist"
    WHERE "spendingCategory" IS NULL
      OR ("isPurchased" AND ("amount" IS NULL OR "spentAt" IS NULL))
  ) THEN
    RAISE EXCEPTION 'Existem gastos sem valor, data ou categoria. Nenhuma coluna foi removida.';
  END IF;
END
$$;

ALTER TABLE "SupplyChecklist"
  ALTER COLUMN "spendingCategory" SET NOT NULL,
  DROP COLUMN "category",
  DROP COLUMN "originalCategory",
  DROP COLUMN "estimatedCost",
  DROP COLUMN "actualCost",
  DROP COLUMN "purchasedAt";
