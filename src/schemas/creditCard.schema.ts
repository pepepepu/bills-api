import { z } from "zod";
import { calendarDay } from "./calendarDay.js";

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

const loan = z.object({
  creditorName: z.string().trim().min(2).max(120),
  description: z.string().trim().max(120).nullish(),
  dueDate: calendarDay,
  creditorPixKey: z.string().trim().max(140).nullish(),
});

const excess = z.enum(["credit", "settle"]);

export const updateCreditCardPaymentSchema = z.object({ excess });

export const createCreditCardPaymentSchema = z
  .object({
    amount: money.positive().refine((v) => Number(v.toFixed(2)) === v),
    month: z.number().int().min(1).max(12),
    year: z.number().int().min(2000).max(2100),
    paidAt: z.string().datetime().optional().nullable(),
    note: z.string().trim().max(200).optional().nullable(),
    source: z.enum(["own_money", "borrowed"]).default("own_money"),
    loan: loan.nullish(),
    excess: excess.optional(),
    idempotencyKey: z.string().trim().min(8).max(100).optional(),
  })
  .refine((data) => data.source !== "borrowed" || !!data.loan, {
    path: ["loan"],
  })
  .refine((data) => data.source === "borrowed" || !data.loan, {
    path: ["loan"],
  });

export const creditCardIdField = z.string().uuid().optional().nullable();

export type CreditCardBank = z.infer<typeof creditCardBank>;
export type CreateCreditCardInput = z.infer<typeof createCreditCardSchema>;
export type UpdateCreditCardInput = z.infer<typeof updateCreditCardSchema>;
export type CreateCreditCardPaymentInput = z.infer<
  typeof createCreditCardPaymentSchema
>;
