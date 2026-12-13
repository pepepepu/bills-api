import { z } from "zod";

export const createSupplySchema = z.object({
  itemName: z.string().min(1),
  category: z.string().min(1),
  estimatedCost: z.number().nonnegative().default(0),
  actualCost: z.number().nonnegative().default(0),
  isPurchased: z.boolean().default(false),
  billingMonth: z.string().regex(/^\d{4}-\d{2}$/),
  /** Pago em dinheiro ou com vale. */
  paymentMethod: z.enum(["cash", "voucher"]).default("cash"),
});

export const updateSupplySchema = z.object({
  itemName: z.string().min(1).optional(),
  category: z.string().min(1).optional(),
  estimatedCost: z.number().nonnegative().optional(),
  actualCost: z.number().nonnegative().optional(),
  isPurchased: z.boolean().optional(),
  billingMonth: z
    .string()
    .regex(/^\d{4}-\d{2}$/)
    .optional(),
  paymentMethod: z.enum(["cash", "voucher"]).optional(),
});

export type CreateSupplyInput = z.infer<typeof createSupplySchema>;
export type UpdateSupplyInput = z.infer<typeof updateSupplySchema>;
