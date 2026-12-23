import { prisma } from "../lib/prisma.js";
import { monthFilter } from "../utils/month.js";
import {
  assertCardLimit,
  creditCardSummarySelect,
  resolveCreditCardId,
} from "./CreditCardService.js";
import {
  CreateExpenseInput,
  UpdateExpenseInput,
} from "../schemas/expense.schema.js";

const include = {
  paidByMember: { select: { id: true, name: true } },
  ownerMember: { select: { id: true, name: true } },
  creditCard: { select: creditCardSummarySelect },
} as const;

/**
 * Regra de visibilidade: contas da casa (isShared) aparecem para todos;
 * contas "só minha" só para o dono (quem lançou).
 * Contas antigas sem dono: vale quem pagou; se nem isso, continuam visíveis
 * (e passam a ter dono na primeira edição).
 */
const visibleTo = (memberId: string) => ({
  OR: [
    { isShared: true },
    { ownerMemberId: memberId },
    { ownerMemberId: null, paidByMemberId: memberId },
    { ownerMemberId: null, paidByMemberId: null },
  ],
});

/** O pagador precisa ser da mesma casa (senão daria para ler o nome de outra pessoa). */
async function assertHouseMember(houseId: string, id?: string | null) {
  if (!id) return;
  const found = await prisma.member.findFirst({ where: { id, houseId } });
  if (!found) throw new Error("Membro não encontrado nesta casa.");
}

export class ExpenseService {
  async create(houseId: string, memberId: string, data: CreateExpenseInput) {
    await assertHouseMember(houseId, data.paidByMemberId);
    const creditCardId = await resolveCreditCardId(
      houseId,
      memberId,
      data.creditCardId,
    );
    if (creditCardId) {
      await assertCardLimit(
        houseId,
        memberId,
        creditCardId,
        data.billingMonth,
        data.amount,
      );
    }
    let finalStatus = data.status;
    if (data.paidByMemberId && data.status === "pending") {
      finalStatus = "paid_by_member";
    }

    return prisma.expense.create({
      data: {
        houseId,
        ownerMemberId: memberId,
        title: data.title,
        amount: data.amount,
        frequency: data.frequency,
        dueDate: data.dueDate ? new Date(data.dueDate) : null,
        isShared: data.isShared,
        paidByMemberId: data.paidByMemberId || null,
        status: finalStatus,
        billingMonth: data.billingMonth,
        creditCardId: creditCardId ?? null,
      },
      include,
    });
  }

  async list(
    houseId: string,
    memberId: string,
    billingMonth?: string | string[],
    frequency?: string,
  ) {
    return prisma.expense.findMany({
      where: {
        houseId,
        ...visibleTo(memberId),
        ...(billingMonth ? { billingMonth: monthFilter(billingMonth) } : {}),
        ...(frequency ? { frequency } : {}),
      },
      include,
      orderBy: {
        createdAt: "desc",
      },
    });
  }

  async getById(houseId: string, memberId: string, id: string) {
    const expense = await prisma.expense.findFirst({
      where: {
        id,
        houseId,
        ...visibleTo(memberId),
      },
      include,
    });

    if (!expense) {
      throw new Error("Despesa não encontrada.");
    }

    return expense;
  }

  async update(
    houseId: string,
    memberId: string,
    id: string,
    data: UpdateExpenseInput,
  ) {
    const current = await this.getById(houseId, memberId, id);
    await assertHouseMember(houseId, data.paidByMemberId);
    const creditCardId = await resolveCreditCardId(
      houseId,
      memberId,
      data.creditCardId,
      current.creditCardId,
    );

    // Só confere o limite se a conta passar a pesar mais no cartão: marcar
    // como paga ou trocar o nome não pode travar num cartão cheio.
    const nextCardId =
      creditCardId === undefined ? current.creditCardId : creditCardId;
    const nextAmount = data.amount ?? Number(current.amount);
    if (
      nextCardId &&
      (nextCardId !== current.creditCardId ||
        nextAmount > Number(current.amount))
    ) {
      await assertCardLimit(
        houseId,
        memberId,
        nextCardId,
        data.billingMonth ?? current.billingMonth,
        nextAmount,
        [id],
      );
    }

    return prisma.expense.update({
      where: { id },
      data: {
        // Conta antiga sem dono passa a ser de quem editou.
        ...(current.ownerMemberId ? {} : { ownerMemberId: memberId }),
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
        ...(creditCardId !== undefined ? { creditCardId } : {}),
      },
      include,
    });
  }

  async delete(houseId: string, memberId: string, id: string) {
    await this.getById(houseId, memberId, id);

    await prisma.expense.delete({
      where: { id },
    });

    return { message: "Despesa excluída com sucesso." };
  }
}
