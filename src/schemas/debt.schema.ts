import { z } from "zod";
import { creditCardIdField } from "./creditCard.schema.js";

const month = z.string().regex(/^\d{4}-\d{2}$/);

const installmentFields = {
  /** Parcela deste mês (ex.: 2 em "2/4"). */
  installmentNumber: z.number().int().positive().optional().nullable(),
  /** Total de parcelas (ex.: 4 em "2/4"). */
  installmentTotal: z.number().int().positive().optional().nullable(),
};

const creditorFields = {
  /** Nome de quem emprestou / para quem se deve. */
  creditorName: z.string().trim().max(120).optional().nullable(),
  /** Chave Pix dessa pessoa. */
  creditorPixKey: z.string().trim().max(140).optional().nullable(),
};

const checkInstallments = (
  d: { installmentNumber?: number | null; installmentTotal?: number | null },
  ctx: z.RefinementCtx,
) => {
  const { installmentNumber: n, installmentTotal: t } = d;
  if ((n == null) !== (t == null)) {
    ctx.addIssue({
      code: "custom",
      message: "Informe a parcela atual e o total de parcelas juntos.",
      path: ["installmentTotal"],
    });
  } else if (n != null && t != null && n > t) {
    ctx.addIssue({
      code: "custom",
      message: "A parcela atual não pode ser maior que o total.",
      path: ["installmentNumber"],
    });
  }
};

export const createDebtSchema = z
  .object({
    debtorMemberId: z.string().uuid().optional().nullable(),
    title: z.string().trim().min(2).max(120),
    amount: z.number().positive(),
    type: z.enum(["individual", "family"]),
    status: z.enum(["open", "paid", "postponed", "rolled_over"]).default("open"),
    targetMonth: month,
    dueDate: z.string().datetime().optional().nullable(),
    ...installmentFields,
    ...creditorFields,
    creditCardId: creditCardIdField,
  })
  .superRefine(checkInstallments);

export const updateDebtSchema = z
  .object({
    debtorMemberId: z.string().uuid().optional().nullable(),
    title: z.string().trim().min(2).max(120).optional(),
    amount: z.number().positive().optional(),
    type: z.enum(["individual", "family"]).optional(),
    status: z.enum(["open", "paid", "postponed", "rolled_over"]).optional(),
    targetMonth: month.optional(),
    dueDate: z.string().datetime().optional().nullable(),
    ...creditorFields,
    creditCardId: creditCardIdField,
  });

export const rolloverDebtSchema = z.object({
  nextMonth: month,
});

export const postponeDebtSchema = z.object({
  newDueDate: z.string().datetime(),
});

export type CreateDebtInput = z.infer<typeof createDebtSchema>;
export type UpdateDebtInput = z.infer<typeof updateDebtSchema>;
export type RolloverDebtInput = z.infer<typeof rolloverDebtSchema>;
export type PostponeDebtInput = z.infer<typeof postponeDebtSchema>;
