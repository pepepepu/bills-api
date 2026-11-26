import { prisma } from "../lib/prisma.js";
import { CreateDebtInput, UpdateDebtInput } from "../schemas/debt.schema.js";

const include = {
  debtorMember: { select: { id: true, name: true } },
} as const;

/**
 * Regra de visibilidade: dívidas da casa ("family") aparecem para todos os
 * membros; dívidas pessoais ("individual") só para o dono (debtorMemberId).
 */
const visibleTo = (memberId: string) => ({
  OR: [{ type: "family" }, { debtorMemberId: memberId }],
});

export class DebtService {
  async create(houseId: string, memberId: string, data: CreateDebtInput) {
    return prisma.debt.create({
      data: {
        houseId,
        // Dívida pessoal é sempre de quem lançou.
        debtorMemberId: data.type === "individual" ? memberId : null,
        title: data.title,
        amount: data.amount,
        type: data.type,
        status: data.status,
        targetMonth: data.targetMonth,
        dueDate: data.dueDate ? new Date(data.dueDate) : null,
      },
      include,
    });
  }

  async list(
    houseId: string,
    memberId: string,
    targetMonth?: string,
    type?: string,
  ) {
    return prisma.debt.findMany({
      where: {
        houseId,
        ...visibleTo(memberId),
        ...(targetMonth ? { targetMonth } : {}),
        ...(type ? { type } : {}),
      },
      include,
      orderBy: { createdAt: "desc" },
    });
  }

  async getById(houseId: string, memberId: string, id: string) {
    const debt = await prisma.debt.findFirst({
      where: { id, houseId, ...visibleTo(memberId) },
      include,
    });

    if (!debt) {
      throw new Error("Dívida não encontrada.");
    }

    return debt;
  }

  async update(
    houseId: string,
    memberId: string,
    id: string,
    data: UpdateDebtInput,
  ) {
    const current = await this.getById(houseId, memberId, id);
    const nextType = data.type ?? current.type;

    return prisma.debt.update({
      where: { id },
      data: {
        debtorMemberId: nextType === "individual" ? memberId : null,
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
      include,
    });
  }

  async postpone(
    houseId: string,
    memberId: string,
    id: string,
    newDueDate: string,
  ) {
    await this.getById(houseId, memberId, id);

    return prisma.debt.update({
      where: { id },
      data: {
        dueDate: new Date(newDueDate),
        status: "postponed",
      },
      include,
    });
  }

  async rollover(
    houseId: string,
    memberId: string,
    id: string,
    nextMonth: string,
  ) {
    const originalDebt = await this.getById(houseId, memberId, id);

    const [updatedOriginal, newRolledDebt] = await prisma.$transaction([
      prisma.debt.update({
        where: { id },
        data: { status: "rolled_over" },
      }),
      prisma.debt.create({
        data: {
          houseId,
          debtorMemberId: originalDebt.debtorMemberId,
          title: `${originalDebt.title} (Rolado de ${originalDebt.targetMonth})`,
          amount: originalDebt.amount,
          type: originalDebt.type,
          status: "open",
          targetMonth: nextMonth,
        },
        include,
      }),
    ]);

    return {
      originalDebt: updatedOriginal,
      newDebt: newRolledDebt,
    };
  }

  async delete(houseId: string, memberId: string, id: string) {
    await this.getById(houseId, memberId, id);

    await prisma.debt.delete({
      where: { id },
    });

    return { message: "Dívida excluída com sucesso." };
  }
}
