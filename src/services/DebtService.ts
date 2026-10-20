import { prisma } from "../lib/prisma.js";
import { CreateDebtInput, UpdateDebtInput } from "../schemas/debt.schema.js";

export class DebtService {
  async create(houseId: string, data: CreateDebtInput) {
    if (data.type === "individual" && !data.debtorMemberId) {
      throw new Error(
        "Dívidas individuais exigem a indicação do membro devedor.",
      );
    }

    return prisma.debt.create({
      data: {
        houseId,
        debtorMemberId: data.type === "individual" ? data.debtorMemberId : null,
        title: data.title,
        amount: data.amount,
        type: data.type,
        status: data.status,
        targetMonth: data.targetMonth,
        dueDate: data.dueDate ? new Date(data.dueDate) : null,
      },
      include: {
        debtorMember: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });
  }

  async list(houseId: string, targetMonth?: string, type?: string) {
    return prisma.debt.findMany({
      where: {
        houseId,
        ...(targetMonth ? { targetMonth } : {}),
        ...(type ? { type } : {}),
      },
      include: {
        debtorMember: {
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
    const debt = await prisma.debt.findFirst({
      where: {
        id,
        houseId,
      },
      include: {
        debtorMember: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    if (!debt) {
      throw new Error("Dívida não encontrada.");
    }

    return debt;
  }

  async update(houseId: string, id: string, data: UpdateDebtInput) {
    await this.getById(houseId, id);

    return prisma.debt.update({
      where: { id },
      data: {
        ...(data.debtorMemberId !== undefined
          ? { debtorMemberId: data.debtorMemberId }
          : {}),
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.amount !== undefined ? { amount: data.amount } : {}),
        ...(data.type !== undefined ? { type: data.type } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(data.targetMonth !== undefined
          ? { targetMonth: data.targetMonth }
          : {}),
        ...(data.dueDate !== undefined
          ? { dueDate: data.dueDate ? new Date(data.dueDate) : null }
          : {}),
      },
      include: {
        debtorMember: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });
  }

  async postpone(houseId: string, id: string, newDueDate: string) {
    await this.getById(houseId, id);

    return prisma.debt.update({
      where: { id },
      data: {
        dueDate: new Date(newDueDate),
        status: "postponed",
      },
      include: {
        debtorMember: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });
  }

  async rollover(houseId: string, id: string, nextMonth: string) {
    const originalDebt = await this.getById(houseId, id);

    const updatedOriginal = await prisma.debt.update({
      where: { id },
      data: {
        status: "rolled_over",
      },
    });

    const newRolledDebt = await prisma.debt.create({
      data: {
        houseId,
        debtorMemberId: originalDebt.debtorMemberId,
        title: `${originalDebt.title} (Rolado de ${originalDebt.targetMonth})`,
        amount: originalDebt.amount,
        type: originalDebt.type,
        status: "open",
        targetMonth: nextMonth,
      },
      include: {
        debtorMember: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    return {
      originalDebt: updatedOriginal,
      newDebt: newRolledDebt,
    };
  }

  async delete(houseId: string, id: string) {
    await this.getById(houseId, id);

    await prisma.debt.delete({
      where: { id },
    });

    return { message: "Dívida excluída com sucesso." };
  }
}
