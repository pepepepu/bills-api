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
});

export type UpdateMeInput = z.infer<typeof updateMeSchema>;
export type RegisterMemberInput = z.infer<typeof registerMemberSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
