import { prisma } from "../lib/prisma.js";
import {
  CreateExpenseInput,
  UpdateExpenseInput,
} from "../schemas/expense.schema.js";

export class ExpenseService {
  async create(houseId: string, data: CreateExpenseInput) {
    let finalStatus = data.status;
    if (data.paidByMemberId && data.status === "pending") {
      finalStatus = "paid_by_member";
    }

    return prisma.expense.create({
      data: {
        houseId,
        title: data.title,
        amount: data.amount,
        frequency: data.frequency,
        dueDate: data.dueDate ? new Date(data.dueDate) : null,
        isShared: data.isShared,
        paidByMemberId: data.paidByMemberId || null,
        status: finalStatus,
        billingMonth: data.billingMonth,
      },
      include: {
        paidByMember: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });
  }

  async list(houseId: string, billingMonth?: string, frequency?: string) {
    return prisma.expense.findMany({
      where: {
        houseId,
        ...(billingMonth ? { billingMonth } : {}),
        ...(frequency ? { frequency } : {}),
      },
      include: {
        paidByMember: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });
  }

  async getById(houseId: string, id: string) {
    const expense = await prisma.expense.findFirst({
      where: {
        id,
        houseId,
      },
      include: {
        paidByMember: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    if (!expense) {
      throw new Error("Despesa não encontrada.");
    }

    return expense;
  }

  async update(houseId: string, id: string, data: UpdateExpenseInput) {
    await this.getById(houseId, id);

    return prisma.expense.update({
      where: { id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.amount !== undefined ? { amount: data.amount } : {}),
        ...(data.frequency !== undefined ? { frequency: data.frequency } : {}),
        ...(data.dueDate !== undefined
          ? { dueDate: data.dueDate ? new Date(data.dueDate) : null }
          : {}),
        ...(data.isShared !== undefined ? { isShared: data.isShared } : {}),
        ...(data.paidByMemberId !== undefined
          ? { paidByMemberId: data.paidByMemberId }
          : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(data.billingMonth !== undefined
          ? { billingMonth: data.billingMonth }
          : {}),
      },
      include: {
        paidByMember: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });
  }

  async delete(houseId: string, id: string) {
    await this.getById(houseId, id);

    await prisma.expense.delete({
      where: { id },
    });

    return { message: "Despesa excluída com sucesso." };
  }
}
