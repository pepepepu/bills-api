import { z } from "zod";

const month = z.string().regex(/^\d{4}-\d{2}$/);

/** salary: salário fixo · extra: valor variável (soma na contribuição) · voucher: vale/benefício */
export const incomeKind = z.enum(["salary", "extra", "voucher"]);

export const createIncomeSchema = z.object({
  title: z.string().min(2),
  amount: z.number().positive(),
  kind: incomeKind.default("salary"),
  received: z.boolean().default(false),
  billingMonth: month,
});

export const updateIncomeSchema = z.object({
  title: z.string().min(2).optional(),
  amount: z.number().positive().optional(),
  kind: incomeKind.optional(),
  received: z.boolean().optional(),
  billingMonth: month.optional(),
});

export const copyIncomesSchema = z.object({
  fromMonth: month,
  toMonth: month,
});

export type CreateIncomeInput = z.infer<typeof createIncomeSchema>;
export type UpdateIncomeInput = z.infer<typeof updateIncomeSchema>;
