WITH expected AS (
  SELECT
    s."id",
    m."category" AS "mapped",
    CASE WHEN s."isPurchased" THEN COALESCE(
      CASE WHEN s."actualCost" > 0 AND s."actualCost" <> 'NaN' THEN s."actualCost" END,
      CASE WHEN s."estimatedCost" > 0 AND s."estimatedCost" <> 'NaN' THEN s."estimatedCost" END,
      0
    ) END AS "amount",
    CASE WHEN s."isPurchased" THEN COALESCE(
      (s."purchasedAt" AT TIME ZONE 'UTC' AT TIME ZONE 'America/Sao_Paulo')::date,
      s."spentAt"
    ) END AS "spentAt",
    CASE
      WHEN NOT s."isPurchased" THEN NULL
      WHEN s."paymentMethod" = 'card' AND c."id" IS NOT NULL THEN c."memberId"
      WHEN NOT s."isShared" THEN s."ownerMemberId"
      ELSE s."paidByMemberId"
    END AS "paidByMemberId",
    s."originalCategory" IS NULL
      OR s."spendingCategory" IS NULL
      OR (
        s."spendingCategory" <> m."category"
        AND NOT (
          s."category" = 'Outros'
          AND s."spendingCategory" IN ('Alimentação', 'Lazer', 'Transporte')
        )
      ) AS "staleCategory"
  FROM "SupplyChecklist" AS s
  LEFT JOIN "CreditCard" AS c ON c."id" = s."creditCardId"
  CROSS JOIN LATERAL (
    SELECT CASE lower(translate(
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
    END AS "category"
  ) AS m
)
UPDATE "SupplyChecklist" AS s
SET
  "originalCategory" = CASE WHEN e."staleCategory" THEN s."category" ELSE s."originalCategory" END,
  "spendingCategory" = CASE WHEN e."staleCategory" THEN e."mapped" ELSE s."spendingCategory" END,
  "amount" = e."amount",
  "spentAt" = e."spentAt",
  "paidByMemberId" = e."paidByMemberId",
  "needsDateReview" = s."needsDateReview"
    AND s."isPurchased"
    AND s."spentAt" IS NOT DISTINCT FROM e."spentAt"
FROM expected AS e
WHERE e."id" = s."id"
  AND (
    e."staleCategory"
    OR s."amount" IS DISTINCT FROM e."amount"
    OR s."spentAt" IS DISTINCT FROM e."spentAt"
    OR s."paidByMemberId" IS DISTINCT FROM e."paidByMemberId"
    OR (NOT s."isPurchased" AND s."needsDateReview")
  );
