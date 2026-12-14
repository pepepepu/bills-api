import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { prisma } from "../lib/prisma.js";
import { env } from "../config/env.js";
import {
  RegisterMemberInput,
  LoginInput,
  UpdateMeInput,
} from "../schemas/member.schema.js";

/** Campos do membro que voltam para o app (nunca a senha). */
const memberSelect = {
  id: true,
  houseId: true,
  name: true,
  email: true,
  monthlyIncome: true,
  pixKey: true,
  cycleStartDay: true,
  emailNotifications: true,
  notifyDaysBefore: true,
  notifyOverdue: true,
  themePreference: true,
  sellerMode: true,
  role: true,
  createdAt: true,
} as const;

/** Sessão curta: depois de 3h a pessoa entra de novo. */
function signToken(m: { id: string; houseId: string; role: string }) {
  return jwt.sign({ sub: m.id, houseId: m.houseId, role: m.role }, env.JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "3h",
  });
}

/** Contas antigas podem ter e-mail com maiúsculas: a busca ignora a caixa. */
const byEmail = (email: string) => ({
  email: { equals: email, mode: "insensitive" as const },
});

export class MemberService {
  async register(data: RegisterMemberInput) {
    const existingMember = await prisma.member.findFirst({
      where: byEmail(data.email),
    });

    if (existingMember) {
      throw new Error("Já existe um membro cadastrado com este e-mail.");
    }

    let targetHouseId = data.houseId;

    if (!targetHouseId) {
      const newHouse = await prisma.house.create({
        data: {
          name: data.houseName || "Casa Principal",
        },
      });
      targetHouseId = newHouse.id;
    } else {
      const houseExists = await prisma.house.findUnique({
        where: { id: targetHouseId },
      });

      if (!houseExists) {
        throw new Error("Casa informada não encontrada.");
      }
    }

    const hashedPassword = await bcrypt.hash(data.password, 10);

    const member = await prisma.member.create({
      data: {
        houseId: targetHouseId,
        name: data.name,
        email: data.email,
        password: hashedPassword,
        monthlyIncome: data.monthlyIncome,
        pixKey: data.pixKey,
        // Só quem cria a casa é admin (é a chave Pix dele que aparece no fechamento).
        role: data.houseId ? "resident" : "admin",
      },
      select: memberSelect,
    });

    return { member, token: signToken(member) };
  }

  async login(data: LoginInput) {
    const member = await prisma.member.findFirst({
      where: byEmail(data.email),
    });

    if (!member) {
      throw new Error("Credenciais inválidas.");
    }

    const passwordMatch = await bcrypt.compare(data.password, member.password);

    if (!passwordMatch) {
      throw new Error("Credenciais inválidas.");
    }

    const safe = await prisma.member.findUniqueOrThrow({
      where: { id: member.id },
      select: memberSelect,
    });
    return { member: safe, token: signToken(safe) };
  }

  async listByHouse(houseId: string) {
    return prisma.member.findMany({
      where: { houseId },
      select: {
        id: true,
        name: true,
        email: true,
        monthlyIncome: true,
        pixKey: true,
        role: true,
        createdAt: true,
      },
      orderBy: { name: "asc" },
    });
  }

  async updateMe(memberId: string, data: UpdateMeInput) {
    const current = await prisma.member.findUnique({ where: { id: memberId } });
    if (!current) throw new Error("Membro não encontrado.");

    const newEmail = data.email?.trim().toLowerCase();
    const changingEmail = !!newEmail && newEmail !== current.email.toLowerCase();
    if (changingEmail) {
      if (!data.currentPassword) {
        throw new Error("Informe sua senha atual para trocar o e-mail.");
      }
      const ok = await bcrypt.compare(data.currentPassword, current.password);
      if (!ok) throw new Error("Senha atual incorreta.");
      const taken = await prisma.member.findFirst({
        where: byEmail(newEmail),
      });
      if (taken) throw new Error("Já existe um membro com este e-mail.");
    }

    return prisma.member.update({
      where: { id: memberId },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.monthlyIncome !== undefined
          ? { monthlyIncome: data.monthlyIncome }
          : {}),
        ...(data.pixKey !== undefined ? { pixKey: data.pixKey } : {}),
        ...(data.cycleStartDay !== undefined
          ? { cycleStartDay: data.cycleStartDay }
          : {}),
        ...(changingEmail ? { email: newEmail } : {}),
        ...(data.emailNotifications !== undefined
          ? { emailNotifications: data.emailNotifications }
          : {}),
        ...(data.notifyDaysBefore !== undefined
          ? { notifyDaysBefore: data.notifyDaysBefore }
          : {}),
        ...(data.notifyOverdue !== undefined
          ? { notifyOverdue: data.notifyOverdue }
          : {}),
        ...(data.themePreference !== undefined
          ? { themePreference: data.themePreference }
          : {}),
        ...(data.sellerMode !== undefined
          ? { sellerMode: data.sellerMode }
          : {}),
      },
      select: memberSelect,
    });
  }
}
