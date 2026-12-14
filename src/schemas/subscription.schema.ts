import { z } from "zod";
import { creditCardIdField } from "./creditCard.schema.js";

const month = z.string().regex(/^\d{4}-\d{2}$/);

const fields = {
  title: z.string().trim().min(2).max(120),
  amount: z.number().positive(),
  /** individual: só o assinante vê · family: cobrada de todos da casa. */
  type: z.enum(["individual", "family"]),
  /** Em quantas pessoas é dividida, contando o assinante (1 = não divide). */
  splitCount: z.number().int().min(1).max(20),
  /** Dia do mês da cobrança. */
  billingDay: z.number().int().min(1).max(31),
  /** Primeiro mês cobrado. */
  startMonth: month,
  /** Último mês cobrado (prazo, ex.: plano anual). Nulo = sem prazo. */
  endMonth: month.optional().nullable(),
};

const checkPeriod = (
  d: { startMonth?: string; endMonth?: string | null },
  ctx: z.RefinementCtx,
) => {
  if (d.startMonth && d.endMonth && d.endMonth < d.startMonth) {
    ctx.addIssue({
      code: "custom",
      message: "O prazo não pode ser antes do primeiro mês.",
      path: ["endMonth"],
    });
  }
};

export const createSubscriptionSchema = z
  .object({
    ...fields,
    splitCount: fields.splitCount.default(1),
    creditCardId: creditCardIdField,
  })
  .superRefine(checkPeriod);

export const updateSubscriptionSchema = z
  .object({
    title: fields.title.optional(),
    amount: fields.amount.optional(),
    type: fields.type.optional(),
    splitCount: fields.splitCount.optional(),
    billingDay: fields.billingDay.optional(),
    startMonth: fields.startMonth.optional(),
    endMonth: fields.endMonth,
    creditCardId: creditCardIdField,
  })
  .superRefine(checkPeriod);

export const toggleSubscriptionSchema = z.object({
  month,
});

export type CreateSubscriptionInput = z.infer<typeof createSubscriptionSchema>;
export type UpdateSubscriptionInput = z.infer<typeof updateSubscriptionSchema>;
