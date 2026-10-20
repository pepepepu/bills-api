import { z } from "zod";

export const createDebtSchema = z.object({
  debtorMemberId: z.string().uuid().optional().nullable(),
  title: z.string().min(2),
  amount: z.number().positive(),
  type: z.enum(["individual", "family"]),
  status: z.enum(["open", "paid", "postponed", "rolled_over"]).default("open"),
  targetMonth: z.string().regex(/^\d{4}-\d{2}$/),
  dueDate: z.string().datetime().optional().nullable(),
});

export const updateDebtSchema = z.object({
  debtorMemberId: z.string().uuid().optional().nullable(),
  title: z.string().min(2).optional(),
  amount: z.number().positive().optional(),
  type: z.enum(["individual", "family"]).optional(),
  status: z.enum(["open", "paid", "postponed", "rolled_over"]).optional(),
  targetMonth: z
    .string()
    .regex(/^\d{4}-\d{2}$/)
    .optional(),
  dueDate: z.string().datetime().optional().nullable(),
});

export const rolloverDebtSchema = z.object({
  nextMonth: z.string().regex(/^\d{4}-\d{2}$/),
});

export const postponeDebtSchema = z.object({
  newDueDate: z.string().datetime(),
});

export type CreateDebtInput = z.infer<typeof createDebtSchema>;
export type UpdateDebtInput = z.infer<typeof updateDebtSchema>;
export type RolloverDebtInput = z.infer<typeof rolloverDebtSchema>;
export type PostponeDebtInput = z.infer<typeof postponeDebtSchema>;
