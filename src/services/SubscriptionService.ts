import { prisma } from "../lib/prisma.js";
import {
  assertCardFitsSubscription,
  creditCardSummarySelect,
  resolveCreditCardId,
} from "./CreditCardService.js";
import {
  CreateSubscriptionInput,
  UpdateSubscriptionInput,
} from "../schemas/subscription.schema.js";
import { dateInCycle, shiftMonth } from "../utils/month.js";

const include = {
  ownerMember: { select: { id: true, name: true } },
  creditCard: { select: creditCardSummarySelect },
} as const;

const visibleTo = (memberId: string) => ({
  OR: [{ type: "family" }, { ownerMemberId: memberId }],
});

export const activeIn = (month: string) => ({
  startMonth: { lte: month },
  OR: [{ endMonth: null }, { endMonth: { gte: month } }],
});

type SubscriptionRow = Awaited<
  ReturnType<typeof prisma.subscription.findFirstOrThrow>
>;

const forMonth = (
  s: SubscriptionRow & { payments?: { billingMonth: string }[] },
  month: string,
  memberCount: number,
  cycleStartDay = 1,
) => {
  const amount = Number(s.amount);
  const people = s.type === "family" ? Math.max(memberCount, 1) : s.splitCount;
  const { payments, ...rest } = s;
  return {
    ...rest,
    billingMonth: month,
    dueDate: dateInCycle(month, s.billingDay, cycleStartDay).toISOString(),
    shareAmount: Number((amount / people).toFixed(2)),
    paid: (payments ?? []).some((p) => p.billingMonth === month),
    automatic: s.creditCardId !== null,
  };
};

export class SubscriptionService {
  async create(houseId: string, memberId: string, data: CreateSubscriptionInput) {
    const creditCardId = await resolveCreditCardId(
      houseId,
      memberId,
      data.creditCardId,
    );
    if (creditCardId) {
      await assertCardFitsSubscription(houseId, memberId, creditCardId, {
        amount: data.amount,
        startMonth: data.startMonth,
        endMonth: data.endMonth ?? null,
      });
    }
    return prisma.subscription.create({
      data: {
        houseId,
        ownerMemberId: memberId,
        title: data.title,
        amount: data.amount,
        type: data.type,
        splitCount: data.splitCount,
        billingDay: data.billingDay,
        startMonth: data.startMonth,
        endMonth: data.endMonth ?? null,
        creditCardId: creditCardId ?? null,
      },
      include,
    });
  }

  async list(houseId: string, memberId: string, month?: string) {
    if (!month) {
      return prisma.subscription.findMany({
        where: { houseId, ...visibleTo(memberId) },
        include,
        orderBy: { billingDay: "asc" },
      });
    }

    const [items, memberCount, viewer] = await Promise.all([
      prisma.subscription.findMany({
        where: {
          houseId,
          AND: [visibleTo(memberId), activeIn(month)],
        },
        include: {
          ...include,
          payments: { where: { billingMonth: month } },
        },
        orderBy: { billingDay: "asc" },
      }),
      prisma.member.count({ where: { houseId } }),
      prisma.member.findUnique({
        where: { id: memberId },
        select: { cycleStartDay: true },
      }),
    ]);

    return items.map((s) =>
      forMonth(s, month, memberCount, viewer?.cycleStartDay ?? 1),
    );
  }

  async listForMonths(houseId: string, memberId: string, months: string[]) {
    const sorted = [...months].sort();
    const first = sorted[0];
    const last = sorted[sorted.length - 1];

    const [items, memberCount, viewer] = await Promise.all([
      prisma.subscription.findMany({
        where: {
          houseId,
          AND: [
            visibleTo(memberId),
            {
              startMonth: { lte: last },
              OR: [{ endMonth: null }, { endMonth: { gte: first } }],
            },
          ],
        },
        include: {
          ...include,
          payments: { where: { billingMonth: { in: months } } },
        },
        orderBy: { billingDay: "asc" },
      }),
      prisma.member.count({ where: { houseId } }),
      prisma.member.findUnique({
        where: { id: memberId },
        select: { cycleStartDay: true },
      }),
    ]);

    const cycleStartDay = viewer?.cycleStartDay ?? 1;
    return new Map(
      months.map((month) => [
        month,
        items
          .filter(
            (s) =>
              s.startMonth <= month && (!s.endMonth || s.endMonth >= month),
          )
          .map((s) => forMonth(s, month, memberCount, cycleStartDay)),
      ]),
    );
  }

  async getById(houseId: string, memberId: string, id: string) {
    const subscription = await prisma.subscription.findFirst({
      where: { id, houseId, ...visibleTo(memberId) },
      include,
    });

    if (!subscription) {
      throw new Error("Assinatura não encontrada.");
    }

    return subscription;
  }

  async update(
    houseId: string,
    memberId: string,
    id: string,
    data: UpdateSubscriptionInput,
  ) {
    const current = await this.getById(houseId, memberId, id);
    const startMonth = data.startMonth ?? current.startMonth;
    const endMonth =
      data.endMonth !== undefined ? data.endMonth : current.endMonth;
    if (endMonth && endMonth < startMonth) {
      throw new Error("O prazo não pode ser antes do primeiro mês.");
    }
    const creditCardId = await resolveCreditCardId(
      houseId,
      memberId,
      data.creditCardId,
      current.creditCardId,
    );

    const nextCardId =
      creditCardId === undefined ? current.creditCardId : creditCardId;
    const nextAmount = data.amount ?? Number(current.amount);
    if (
      nextCardId &&
      (nextCardId !== current.creditCardId ||
        nextAmount > Number(current.amount))
    ) {
      await assertCardFitsSubscription(
        houseId,
        memberId,
        nextCardId,
        { amount: nextAmount, startMonth, endMonth: endMonth ?? null },
        id,
      );
    }

    return prisma.subscription.update({
      where: { id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.amount !== undefined ? { amount: data.amount } : {}),
        ...(data.type !== undefined ? { type: data.type } : {}),
        ...(data.splitCount !== undefined
          ? { splitCount: data.splitCount }
          : {}),
        ...(data.billingDay !== undefined
          ? { billingDay: data.billingDay }
          : {}),
        startMonth,
        endMonth: endMonth ?? null,
        ...(creditCardId !== undefined ? { creditCardId } : {}),
      },
      include,
    });
  }

  async togglePaid(houseId: string, memberId: string, id: string, month: string) {
    await this.getById(houseId, memberId, id);

    const existing = await prisma.subscriptionPayment.findUnique({
      where: { subscriptionId_billingMonth: { subscriptionId: id, billingMonth: month } },
    });

    if (existing) {
      await prisma.subscriptionPayment.delete({ where: { id: existing.id } });
    } else {
      await prisma.subscriptionPayment.create({
        data: { subscriptionId: id, billingMonth: month },
      });
    }

    return { id, billingMonth: month, paid: !existing };
  }

  async delete(houseId: string, memberId: string, id: string, fromMonth?: string) {
    const current = await this.getById(houseId, memberId, id);

    if (fromMonth && fromMonth > current.startMonth) {
      const endMonth = shiftMonth(fromMonth, -1);
      await prisma.subscription.update({
        where: { id },
        data: {
          endMonth:
            current.endMonth && current.endMonth < endMonth
              ? current.endMonth
              : endMonth,
        },
      });
      return { message: "Assinatura encerrada.", endMonth };
    }

    await prisma.subscription.delete({ where: { id } });
    return { message: "Assinatura excluída com sucesso." };
  }
}
