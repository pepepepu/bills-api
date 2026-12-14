import { z } from "zod";

/** personal: Quem me deve · sale: venda */
export const receivableKind = z.enum(["personal", "sale"]);
export const receivablePaymentMethod = z.enum([
  "pix",
  "cash",
  "card",
  "boleto",
  "other",
]);
export const receivableStatus = z.enum(["open", "partial", "paid", "overdue"]);

/** Telefone com 10 a 13 dígitos (aceita máscara). */
const phone = z
  .string()
  .transform((v) => v.replace(/\D/g, ""))
  .refine((v) => v.length >= 10 && v.length <= 13, {
    message: "Telefone deve ter de 10 a 13 dígitos.",
  });

const date = z.string().datetime();

export const createReceivableSchema = z
  .object({
    kind: receivableKind.default("personal"),
    debtorName: z.string().trim().min(1).max(120),
    debtorPhone: phone.optional().nullable(),
    /** Motivo ou produto. */
    title: z.string().trim().min(1).max(120),
    originalAmount: z.number().positive(),
    /** Desconto fixo em R$. */
    discount: z.number().nonnegative().default(0),
    saleDate: date.optional().nullable(),
    /** Vencimento da 1ª parcela; as demais vencem mês a mês. */
    firstDueDate: date,
    installmentTotal: z.number().int().min(1).max(60).default(1),
    /** Quantas parcelas já foram pagas (as primeiras). */
    paidInstallments: z.number().int().min(0).default(0),
    paymentMethod: receivablePaymentMethod.optional().nullable(),
    notes: z.string().trim().max(500).optional().nullable(),
  })
  .refine((d) => d.discount < d.originalAmount, {
    message: "O desconto deve ser menor que o valor.",
    path: ["discount"],
  })
  .refine((d) => d.paidInstallments <= d.installmentTotal, {
    message: "Parcelas pagas não podem passar do total.",
    path: ["paidInstallments"],
  });

export const updateReceivableSchema = z.object({
  kind: receivableKind.optional(),
  debtorName: z.string().trim().min(1).max(120).optional(),
  debtorPhone: phone.optional().nullable(),
  title: z.string().trim().min(1).max(120).optional(),
  originalAmount: z.number().positive().optional(),
  discount: z.number().nonnegative().optional(),
  saleDate: date.optional().nullable(),
  firstDueDate: date.optional(),
  installmentTotal: z.number().int().min(1).max(60).optional(),
  paymentMethod: receivablePaymentMethod.optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export type CreateReceivableInput = z.infer<typeof createReceivableSchema>;
export type UpdateReceivableInput = z.infer<typeof updateReceivableSchema>;
export type ReceivableKind = z.infer<typeof receivableKind>;
export type ReceivableStatus = z.infer<typeof receivableStatus>;
