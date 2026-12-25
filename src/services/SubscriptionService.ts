import type { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { inTransaction, lockCards } from "../lib/transaction.js";
import {
  assertCardFitsSubscription,
  creditCardSummarySelect,
  resolveCreditCardId,
} from "./CreditCardService.js";
import {
  CreateSubscriptionInput,
  UpdateSubscriptionInput,
} from "../schemas/subscription.schema.js";
import { toCents } from "../utils/invoice.js";
import { dateInCycle, dayKey, shiftMonth } from "../utils/month.js";
import { noonOfDay } from "../utils/spending.js";
import {
  forgetSubscriptionPayment,
  keepSubscriptionHistory,
  recordSubscriptionPayment,
} from "./subscriptionHistory.js";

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

const monthInclude = (months: string[]) => ({
  ...include,
  payments: { where: { billingMonth: { in: months } } },
  charges: {
    where: { billingMonth: { in: months } },
    include: { creditCard: { select: creditCardSummarySelect } },
  },
});

type SubscriptionRow = Prisma.SubscriptionGetPayload<{
  include: ReturnType<typeof monthInclude>;
}>;

const forMonth = (
  s: SubscriptionRow,
  month: string,
  memberCount: number,
  cycleStartDay = 1,
) => {
  const people = s.type === "family" ? Math.max(memberCount, 1) : s.splitCount;
  const { payments, charges, ...rest } = s;
  const record = charges.find((c) => c.billingMonth === month);
  const { amount, creditCardId, creditCard } = record ?? s;
  return {
    ...rest,
    amount,
    creditCardId,
    creditCard,
    currentAmount: s.amount,
    currentCreditCardId: s.creditCardId,
    billingMonth: month,
    dueDate: (record
      ? noonOfDay(dayKey(record.chargedOn))
      : dateInCycle(month, s.billingDay, cycleStartDay)
    ).toISOString(),
    shareAmount: Math.round(toCents(amount) / people) / 100,
    paid: payments.some((p) => p.billingMonth === month),
    automatic: creditCardId !== null,
  };
};

export class SubscriptionService {
  async create(
    houseId: string,
    memberId: string,
    data: CreateSubscriptionInput,
  ) {
    return inTransaction(async (tx) => {
      const creditCardId = await resolveCreditCardId(
        houseId,
        memberId,
        data.creditCardId,
        null,
        tx,
      );
      if (creditCardId) {
        await lockCards(tx, houseId, [creditCardId]);
        await assertCardFitsSubscription(
          houseId,
          memberId,
          creditCardId,
          {
            amount: data.amount,
            startMonth: data.startMonth,
            endMonth: data.endMonth ?? null,
          },
          undefined,
          tx,
        );
      }
      return tx.subscription.create({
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
          cardLinkedAt: creditCardId ? new Date() : null,
        },
        include,
      });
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
        include: monthInclude([month]),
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
        include: monthInclude(months),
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
    return inTransaction(async (tx) => {
      const creditCardId = await resolveCreditCardId(
        houseId,
        memberId,
        data.creditCardId,
        current.creditCardId,
        tx,
      );

      const nextCardId =
        creditCardId === undefined ? current.creditCardId : creditCardId;
      const nextAmount = data.amount ?? Number(current.amount);
      const changesCard = nextCardId !== current.creditCardId;
      await lockCards(tx, houseId, [current.creditCardId, nextCardId]);
      if (nextCardId && (changesCard || nextAmount > Number(current.amount))) {
        await assertCardFitsSubscription(
          houseId,
          memberId,
          nextCardId,
          { amount: nextAmount, startMonth, endMonth: endMonth ?? null },
          id,
          tx,
        );
      }
      await keepSubscriptionHistory(tx, id, {
        amount: nextAmount,
        billingDay: data.billingDay ?? current.billingDay,
        creditCardId: nextCardId,
      });

      return tx.subscription.update({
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
          ...(changesCard
            ? {
                creditCardId: nextCardId,
                cardLinkedAt: nextCardId ? new Date() : null,
              }
            : {}),
        },
        include,
      });
    });
  }

  async togglePaid(
    houseId: string,
    memberId: string,
    id: string,
    month: string,
  ) {
    await this.getById(houseId, memberId, id);

    return inTransaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Subscription" WHERE "id" = ${id} FOR UPDATE`;
      const existing = await tx.subscriptionPayment.findUnique({
        where: {
          subscriptionId_billingMonth: {
            subscriptionId: id,
            billingMonth: month,
          },
        },
      });

      if (existing) {
        await tx.subscriptionPayment.delete({ where: { id: existing.id } });
        await forgetSubscriptionPayment(tx, id, month);
      } else {
        await tx.subscriptionPayment.create({
          data: { subscriptionId: id, billingMonth: month },
        });
        await recordSubscriptionPayment(tx, id, month);
      }

      return { id, billingMonth: month, paid: !existing };
    });
  }

  async delete(
    houseId: string,
    memberId: string,
    id: string,
    fromMonth?: string,
  ) {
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
