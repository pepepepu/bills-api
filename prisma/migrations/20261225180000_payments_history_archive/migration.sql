ALTER TABLE "CreditCard"
  ADD COLUMN IF NOT EXISTS "isArchived" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3);

ALTER TABLE "CreditCardPayment"
  ADD COLUMN IF NOT EXISTS "source" TEXT NOT NULL DEFAULT 'own_money',
  ADD COLUMN IF NOT EXISTS "linkedDebtId" TEXT,
  ADD COLUMN IF NOT EXISTS "idempotencyKey" TEXT;

ALTER TABLE "Debt"
  ADD COLUMN IF NOT EXISTS "rolledFromId" TEXT;

ALTER TABLE "Subscription"
  ADD COLUMN IF NOT EXISTS "cardLinkedAt" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "SubscriptionCharge" (
  "id" TEXT NOT NULL,
  "subscriptionId" TEXT NOT NULL,
  "billingMonth" TEXT NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "chargedOn" DATE NOT NULL,
  "creditCardId" TEXT,
  "automatic" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SubscriptionCharge_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CreditCardPayment_linkedDebtId_key" ON "CreditCardPayment"("linkedDebtId");
CREATE UNIQUE INDEX IF NOT EXISTS "CreditCardPayment_creditCardId_idempotencyKey_key" ON "CreditCardPayment"("creditCardId", "idempotencyKey");
CREATE UNIQUE INDEX IF NOT EXISTS "Debt_rolledFromId_key" ON "Debt"("rolledFromId");
CREATE UNIQUE INDEX IF NOT EXISTS "SubscriptionCharge_subscriptionId_billingMonth_key" ON "SubscriptionCharge"("subscriptionId", "billingMonth");
CREATE INDEX IF NOT EXISTS "SubscriptionCharge_creditCardId_idx" ON "SubscriptionCharge"("creditCardId");

ALTER TABLE "CreditCardPayment" DROP CONSTRAINT IF EXISTS "CreditCardPayment_linkedDebtId_fkey";
ALTER TABLE "CreditCardPayment" ADD CONSTRAINT "CreditCardPayment_linkedDebtId_fkey" FOREIGN KEY ("linkedDebtId") REFERENCES "Debt"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Debt" DROP CONSTRAINT IF EXISTS "Debt_rolledFromId_fkey";
ALTER TABLE "Debt" ADD CONSTRAINT "Debt_rolledFromId_fkey" FOREIGN KEY ("rolledFromId") REFERENCES "Debt"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "SubscriptionCharge" DROP CONSTRAINT IF EXISTS "SubscriptionCharge_subscriptionId_fkey";
ALTER TABLE "SubscriptionCharge" ADD CONSTRAINT "SubscriptionCharge_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SubscriptionCharge" DROP CONSTRAINT IF EXISTS "SubscriptionCharge_creditCardId_fkey";
ALTER TABLE "SubscriptionCharge" ADD CONSTRAINT "SubscriptionCharge_creditCardId_fkey" FOREIGN KEY ("creditCardId") REFERENCES "CreditCard"("id") ON DELETE SET NULL ON UPDATE CASCADE;

UPDATE "Subscription"
SET "cardLinkedAt" = "createdAt"
WHERE "creditCardId" IS NOT NULL AND "cardLinkedAt" IS NULL;

INSERT INTO "SubscriptionCharge" ("id", "subscriptionId", "billingMonth", "amount", "chargedOn", "creditCardId")
SELECT
  gen_random_uuid()::text,
  marked."subscriptionId",
  marked."billingMonth",
  marked."amount",
  marked."firstDay" + LEAST(
    marked."billingDay",
    EXTRACT(DAY FROM marked."firstDay" + INTERVAL '1 month' - INTERVAL '1 day')::int
  ) - 1,
  marked."creditCardId"
FROM (
  SELECT
    p."subscriptionId",
    p."billingMonth",
    s."amount",
    s."billingDay",
    s."creditCardId",
    (
      to_date(p."billingMonth" || '-01', 'YYYY-MM-DD')
      - CASE WHEN m."cycleStartDay" > 1 AND s."billingDay" >= m."cycleStartDay"
          THEN INTERVAL '1 month' ELSE INTERVAL '0' END
    )::date AS "firstDay"
  FROM "SubscriptionPayment" AS p
  JOIN "Subscription" AS s ON s."id" = p."subscriptionId"
  LEFT JOIN "CreditCard" AS c ON c."id" = s."creditCardId"
  JOIN "Member" AS m ON m."id" = COALESCE(c."memberId", s."ownerMemberId")
) AS marked
ON CONFLICT ("subscriptionId", "billingMonth") DO NOTHING;
