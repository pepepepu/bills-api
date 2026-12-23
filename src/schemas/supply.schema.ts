import { z } from "zod";
import { creditCardIdField } from "./creditCard.schema.js";

/** Opções do select de categoria, na ordem em que aparecem. */
export const SUPPLY_CATEGORIES = [
  "Mercado",
  "Feira",
  "Açougue",
  "Padaria",
  "Bebidas",
  "Limpeza",
  "Higiene",
  "Farmácia",
  "Pets",
  "Casa",
  "Outros",
] as const;

const paymentMethod = z.enum(["cash", "voucher", "card"]);

export const createSupplySchema = z.object({
  itemName: z.string().trim().min(1).max(80),
  category: z.string().trim().min(1).max(40),
  estimatedCost: z.number().nonnegative().default(0),
  actualCost: z.number().nonnegative().default(0),
  isPurchased: z.boolean().default(false),
  billingMonth: z.string().regex(/^\d{4}-\d{2}$/),
  /** true = da casa (todos veem); false = pessoal (só quem lançou). */
  isShared: z.boolean().default(true),
  /** Dinheiro, vale ou cartão. Sem informar: cartão se vier creditCardId. */
  paymentMethod: paymentMethod.optional(),
  creditCardId: creditCardIdField,
});

export const updateSupplySchema = z.object({
  itemName: z.string().trim().min(1).max(80).optional(),
  category: z.string().trim().min(1).max(40).optional(),
  estimatedCost: z.number().nonnegative().optional(),
  actualCost: z.number().nonnegative().optional(),
  isPurchased: z.boolean().optional(),
  billingMonth: z
    .string()
    .regex(/^\d{4}-\d{2}$/)
    .optional(),
  isShared: z.boolean().optional(),
  paymentMethod: paymentMethod.optional(),
  creditCardId: creditCardIdField,
});

export const toggleSupplySchema = z.object({
  actualCost: z.number().nonnegative().optional().nullable(),
});

export type CreateSupplyInput = z.infer<typeof createSupplySchema>;
export type UpdateSupplyInput = z.infer<typeof updateSupplySchema>;
