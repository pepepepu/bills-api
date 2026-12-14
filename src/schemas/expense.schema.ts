import { z } from "zod";
import { creditCardIdField } from "./creditCard.schema.js";

export const createExpenseSchema = z.object({
  title: z.string().trim().min(2).max(120),
  amount: z.number().positive(),
  frequency: z.enum(["monthly", "weekly", "daily"]),
  dueDate: z.string().datetime().optional().nullable(),
  isShared: z.boolean().default(true),
  paidByMemberId: z.string().uuid().optional().nullable(),
  status: z
    .enum(["pending", "paid_by_pool", "paid_by_member"])
    .default("pending"),
  billingMonth: z.string().regex(/^\d{4}-\d{2}$/),
  creditCardId: creditCardIdField,
});

export const updateExpenseSchema = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  amount: z.number().positive().optional(),
  frequency: z.enum(["monthly", "weekly", "daily"]).optional(),
  dueDate: z.string().datetime().optional().nullable(),
  isShared: z.boolean().optional(),
  paidByMemberId: z.string().uuid().optional().nullable(),
  status: z.enum(["pending", "paid_by_pool", "paid_by_member"]).optional(),
  billingMonth: z
    .string()
    .regex(/^\d{4}-\d{2}$/)
    .optional(),
  creditCardId: creditCardIdField,
});

export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
export type UpdateExpenseInput = z.infer<typeof updateExpenseSchema>;
