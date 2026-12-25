import { z } from "zod";

const month = z.string().regex(/^\d{4}-\d{2}$/);

export const incomeKind = z.enum(["salary", "extra", "voucher"]);

export const createIncomeSchema = z.object({
  title: z.string().trim().min(2).max(120),
  amount: z.number().positive(),
  kind: incomeKind.default("salary"),
  received: z.boolean().default(false),
  billingMonth: month,
  isShared: z.boolean().default(false),
  expectedDate: z.string().datetime().optional().nullable(),
});

export const updateIncomeSchema = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  amount: z.number().positive().optional(),
  kind: incomeKind.optional(),
  received: z.boolean().optional(),
  billingMonth: month.optional(),
  isShared: z.boolean().optional(),
  expectedDate: z.string().datetime().optional().nullable(),
});

export const incomeScope = z.enum(["mine", "house", "available", "all"]);

export const copyIncomesSchema = z.object({
  fromMonth: month,
  toMonth: month,
});

export type CreateIncomeInput = z.infer<typeof createIncomeSchema>;
export type UpdateIncomeInput = z.infer<typeof updateIncomeSchema>;
export type IncomeScope = z.infer<typeof incomeScope>;
