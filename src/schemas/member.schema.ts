import { z } from "zod";

/** E-mail sempre em minúsculas, para não virar duas contas por causa de maiúsculas. */
const email = z.string().trim().toLowerCase().email().max(254);
/** bcrypt só considera os primeiros 72 bytes. */
const newPassword = z.string().min(8).max(72);

export const registerMemberSchema = z.object({
  houseName: z.string().trim().min(2).max(80).optional(),
  houseId: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(80),
  email,
  password: newPassword,
  monthlyIncome: z.number().nonnegative(),
  pixKey: z.string().trim().max(140).optional(),
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1).max(72),
});

export const updateMeSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  monthlyIncome: z.number().nonnegative().optional(),
  pixKey: z.string().trim().max(140).optional().nullable(),
  /** Dia em que começa a janela de pagamentos (1-28). */
  cycleStartDay: z.number().int().min(1).max(28).optional(),
  /** Novo e-mail de login. Exige a senha atual. */
  email: email.optional(),
  currentPassword: z.string().min(1).max(72).optional(),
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
