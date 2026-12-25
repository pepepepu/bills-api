import { z } from "zod";

export const SPENDING_CATEGORIES = [
  "Mercado",
  "Alimentação",
  "Lazer",
  "Transporte",
  "Saúde",
  "Casa",
  "Pessoal",
  "Pets",
  "Outros",
] as const;

const MAX_AMOUNT = 9_999_999_999.99;

const isCalendarDay = (value: string) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
};

const description = z.string().trim().min(1).max(80);
const amount = z
  .number()
  .positive()
  .max(MAX_AMOUNT)
  .refine((value) => Number(value.toFixed(2)) === value);
const spentAt = z
  .string()
  .regex(/^20\d{2}-\d{2}-\d{2}$/)
  .refine(isCalendarDay);
const spendingCategory = z.enum(SPENDING_CATEGORIES);
const paymentMethod = z.enum(["cash", "voucher", "card"]);
const reference = z.string().uuid().nullish();

type Payment = {
  paymentMethod?: z.infer<typeof paymentMethod>;
  creditCardId?: string | null;
};

const cardOnlyWithCard = (data: Payment) =>
  !data.creditCardId || !data.paymentMethod || data.paymentMethod === "card";
const cardIssue = { path: ["creditCardId"] };

export const createSpendingSchema = z
  .object({
    description,
    amount,
    spentAt,
    spendingCategory,
    isShared: z.boolean().default(true),
    paymentMethod,
    creditCardId: reference,
    paidByMemberId: reference,
  })
  .refine(cardOnlyWithCard, cardIssue)
  .refine(
    (data) => data.paymentMethod !== "card" || !!data.creditCardId,
    cardIssue,
  );

const editable = {
  description: description.optional(),
  spendingCategory: spendingCategory.optional(),
  isShared: z.boolean().optional(),
  paymentMethod: paymentMethod.optional(),
  creditCardId: reference,
  paidByMemberId: reference,
};

export const updateSpendingSchema = z
  .object({
    ...editable,
    amount: amount.optional(),
    spentAt: spentAt.optional(),
    confirmDate: z.literal(true).optional(),
  })
  .refine(cardOnlyWithCard, cardIssue);

export const convertSpendingSchema = z
  .object({ ...editable, amount, spentAt })
  .refine(cardOnlyWithCard, cardIssue);

export const spendingQuerySchema = z.object({
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional(),
  category: spendingCategory.optional(),
  paymentMethod: paymentMethod.optional(),
  creditCardId: z.string().uuid().optional(),
  scope: z.enum(["all", "house", "mine"]).default("all"),
  needsDateReview: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});

export type SpendingCategory = z.infer<typeof spendingCategory>;
export type CreateSpendingInput = z.infer<typeof createSpendingSchema>;
export type UpdateSpendingInput = z.infer<typeof updateSpendingSchema>;
export type ConvertSpendingInput = z.infer<typeof convertSpendingSchema>;
export type SpendingQuery = z.infer<typeof spendingQuerySchema>;
