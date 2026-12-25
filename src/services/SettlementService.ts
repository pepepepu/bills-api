import { prisma } from "../lib/prisma.js";
import {
  calculateProportions,
  settlementTransfers,
} from "../utils/calculateProportions.js";
import { fromCents, sumCents, toCents } from "../utils/invoice.js";
import { spentAmount, spentDay } from "../utils/spending.js";
import { monthlyIncomes } from "./houseShares.js";
import { SubscriptionService } from "./SubscriptionService.js";

const subscriptionService = new SubscriptionService();

const cardOwner = { creditCard: { select: { memberId: true } } } as const;

export class SettlementService {
  async getMonthlyReport(
    houseId: string,
    viewerId: string,
    billingMonth: string,
  ) {
    const house = await prisma.house.findUnique({
      where: { id: houseId },
      include: {
        members: {
          where: { role: "admin" },
          select: { pixKey: true, name: true },
          take: 1,
        },
      },
    });

    if (!house) {
      throw new Error("Casa não encontrada.");
    }

    const [incomes, expenses, subscriptions, debts, spendings] =
      await Promise.all([
        monthlyIncomes(houseId, [billingMonth]),
        prisma.expense.findMany({
          where: { houseId, billingMonth, isShared: true },
          include: cardOwner,
          orderBy: { createdAt: "asc" },
        }),
        subscriptionService.listForMonths(houseId, viewerId, [billingMonth]),
        prisma.debt.findMany({
          where: {
            houseId,
            targetMonth: billingMonth,
            type: "family",
            status: { in: ["open", "postponed"] },
          },
          include: cardOwner,
          orderBy: { createdAt: "asc" },
        }),
        prisma.supplyChecklist.findMany({
          where: { houseId, billingMonth, isShared: true, isPurchased: true },
          include: cardOwner,
          orderBy: [{ spentAt: "asc" }, { id: "asc" }],
        }),
      ]);
    const members = incomes.get(billingMonth) ?? [];

    const houseSpendings = spendings.map((s) => ({
      kind: "spending" as const,
      id: s.id,
      title: s.itemName,
      cents: toCents(spentAmount(s)),
      date: spentDay(s),
      paidByMemberId: s.creditCard?.memberId ?? s.paidByMemberId,
    }));
    const withoutPayer = houseSpendings.filter((s) => !s.paidByMemberId);

    const sharedExpenses = [
      ...expenses.map((e) => ({
        kind: "expense" as const,
        id: e.id,
        title: e.title,
        cents: toCents(e.amount),
        date: e.dueDate?.toISOString().slice(0, 10) ?? null,
        paidByMemberId: e.creditCard?.memberId ?? e.paidByMemberId,
      })),
      ...(subscriptions.get(billingMonth) ?? [])
        .filter((s) => s.type === "family")
        .map((s) => ({
          kind: "subscription" as const,
          id: s.id,
          title: s.title,
          cents: toCents(s.amount),
          date: s.dueDate.slice(0, 10),
          paidByMemberId: s.creditCard?.memberId ?? s.ownerMemberId,
        })),
      ...houseSpendings.filter((s) => s.paidByMemberId),
    ];
    const sharedDebts = debts.map((d) => ({
      kind: "debt" as const,
      id: d.id,
      title: d.title,
      cents: toCents(d.amount),
      date: d.dueDate?.toISOString().slice(0, 10) ?? null,
      paidByMemberId: d.creditCard?.memberId ?? null,
    }));

    const report = calculateProportions(members, sharedExpenses, sharedDebts);
    const serializeItem = <T extends { cents: number }>({
      cents,
      ...item
    }: T) => ({ ...item, amount: fromCents(cents) });
    const [admin] = house.members;

    return {
      houseName: house.name,
      billingMonth,
      housePixAccount: {
        receiverName: admin?.name || "Conta da Casa",
        pixKey: admin?.pixKey || null,
      },
      totalExpenses: fromCents(report.totalExpenses),
      totalIndividualDebts: 0,
      totalSharedDebts: fromCents(report.totalDebts),
      balances: report.balances.map((balance, index) => {
        const member = members[index];
        const own = member.id === viewerId;
        return {
          memberId: member.id,
          name: member.name,
          pixKey: member.pixKey,
          monthlyIncome: own ? fromCents(member.incomeCents) : null,
          baseIncome: own ? fromCents(member.baseCents) : null,
          extraIncome: own ? fromCents(member.extraCents) : null,
          incomeRatio: balance.incomeRatio,
          expectedShare: fromCents(balance.expectedShare),
          directPayments: fromCents(balance.directPayments),
          debtsOwed: fromCents(balance.debtsOwed),
          netBalance: fromCents(balance.netBalance),
          status: balance.status,
        };
      }),
      transfers: settlementTransfers(report.balances).map(serializeItem),
      items: [...sharedExpenses, ...sharedDebts].map(serializeItem),
      spendingsWithoutPayer: {
        count: withoutPayer.length,
        total: fromCents(sumCents(withoutPayer.map((s) => s.cents))),
        items: withoutPayer.map(serializeItem),
      },
    };
  }
}
