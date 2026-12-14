import { z } from "zod";

export const CREDIT_CARD_BANKS = [
  "nubank",
  "mercado_pago",
  "picpay",
  "inter",
  "meliuz",
  "caixa",
  "banco_do_brasil",
  "bradesco",
  "itau",
  "santander",
  "c6",
  "neon",
  "pagbank",
  "will",
  "btg",
  "xp",
  "outro",
] as const;

export const creditCardBank = z.enum(CREDIT_CARD_BANKS);

const money = z.number().finite();
const day = z.number().int().min(1).max(31);

export const createCreditCardSchema = z.object({
  bank: creditCardBank,
  limit: money.positive(),
  initialUsedLimit: money.min(0).default(0),
  closingDay: day,
  dueDay: day,
});

export const updateCreditCardSchema = z.object({
  bank: creditCardBank.optional(),
  limit: money.positive().optional(),
  initialUsedLimit: money.min(0).optional(),
  closingDay: day.optional(),
  dueDay: day.optional(),
});

export const createCreditCardPaymentSchema = z.object({
  amount: money.positive(),
  month: z.number().int().min(1).max(12),
  year: z.number().int().min(2000).max(2100),
  paidAt: z.string().datetime().optional().nullable(),
  note: z.string().trim().max(200).optional().nullable(),
});

export const creditCardIdField = z.string().uuid().optional().nullable();

export type CreditCardBank = z.infer<typeof creditCardBank>;
export type CreateCreditCardInput = z.infer<typeof createCreditCardSchema>;
export type UpdateCreditCardInput = z.infer<typeof updateCreditCardSchema>;
export type CreateCreditCardPaymentInput = z.infer<
  typeof createCreditCardPaymentSchema
>;
