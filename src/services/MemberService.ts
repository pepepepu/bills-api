import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { prisma } from "../lib/prisma.js";
import { env } from "../config/env.js";
import {
  RegisterMemberInput,
  LoginInput,
  UpdateMeInput,
} from "../schemas/member.schema.js";

export class MemberService {
  async register(data: RegisterMemberInput) {
    const existingMember = await prisma.member.findUnique({
      where: { email: data.email },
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

    const hashedPassword = await bcrypt.hash(data.password, 8);

    const member = await prisma.member.create({
      data: {
        houseId: targetHouseId,
        name: data.name,
        email: data.email,
        password: hashedPassword,
        monthlyIncome: data.monthlyIncome,
        pixKey: data.pixKey,
        role: data.role,
      },
      select: {
        id: true,
        houseId: true,
        name: true,
        email: true,
        monthlyIncome: true,
        pixKey: true,
        role: true,
        createdAt: true,
      },
    });

    const token = jwt.sign(
      {
        sub: member.id,
        houseId: member.houseId,
        role: member.role,
      },
      env.JWT_SECRET,
      { expiresIn: "30d" },
    );

    return { member, token };
  }

  async login(data: LoginInput) {
    const member = await prisma.member.findUnique({
      where: { email: data.email },
    });

    if (!member) {
      throw new Error("Credenciais inválidas.");
    }

    const passwordMatch = await bcrypt.compare(data.password, member.password);

    if (!passwordMatch) {
      throw new Error("Credenciais inválidas.");
    }

    const token = jwt.sign(
      {
        sub: member.id,
        houseId: member.houseId,
        role: member.role,
      },
      env.JWT_SECRET,
      { expiresIn: "30d" },
    );

    return {
      member: {
        id: member.id,
        houseId: member.houseId,
        name: member.name,
        email: member.email,
        monthlyIncome: member.monthlyIncome,
        pixKey: member.pixKey,
        role: member.role,
      },
      token,
    };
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
    return prisma.member.update({
      where: { id: memberId },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.monthlyIncome !== undefined
          ? { monthlyIncome: data.monthlyIncome }
          : {}),
        ...(data.pixKey !== undefined ? { pixKey: data.pixKey } : {}),
      },
      select: {
        id: true,
        houseId: true,
        name: true,
        email: true,
        monthlyIncome: true,
        pixKey: true,
        role: true,
      },
    });
  }
}
