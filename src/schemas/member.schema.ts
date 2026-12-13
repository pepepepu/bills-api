import { z } from "zod";

export const registerMemberSchema = z.object({
  houseName: z.string().min(2).optional(),
  houseId: z.string().uuid().optional(),
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(6),
  monthlyIncome: z.number().nonnegative(),
  pixKey: z.string().optional(),
  role: z.enum(["admin", "resident"]).default("resident"),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const updateMeSchema = z.object({
  name: z.string().min(2).optional(),
  monthlyIncome: z.number().nonnegative().optional(),
  pixKey: z.string().optional().nullable(),
  /** Dia em que começa a janela de pagamentos (1-28). */
  cycleStartDay: z.number().int().min(1).max(28).optional(),
  /** Novo e-mail de login. Exige a senha atual. */
  email: z.string().email().optional(),
  currentPassword: z.string().min(1).optional(),
  emailNotifications: z.boolean().optional(),
  notifyDaysBefore: z.number().int().min(0).max(7).optional(),
  notifyOverdue: z.boolean().optional(),
  /** Tema do app. "system" segue o aparelho. */
  themePreference: z.enum(["light", "dark", "system"]).optional(),
  /** Modo vendedor: libera a aba de vendas. */
  sellerMode: z.boolean().optional(),
});

export type UpdateMeInput = z.infer<typeof updateMeSchema>;
export type RegisterMemberInput = z.infer<typeof registerMemberSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
