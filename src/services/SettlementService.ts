import { prisma } from "../lib/prisma.js";
import { calculateProportions } from "../utils/calculateProportions.js";
import { activeIn } from "./SubscriptionService.js";

export class SettlementService {
  async getMonthlyReport(houseId: string, billingMonth: string) {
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

    const [members, expenses, familySubscriptions, sharedDebts, extras] =
      await Promise.all([
        prisma.member.findMany({
          where: { houseId },
        }),
        prisma.expense.findMany({
          where: {
            houseId,
            billingMonth,
            isShared: true,
          },
        }),
        prisma.subscription.findMany({
          where: { houseId, type: "family", ...activeIn(billingMonth) },
        }),
        prisma.debt.findMany({
          where: {
            houseId,
            targetMonth: billingMonth,
            type: "family",
            status: { in: ["open", "postponed"] },
          },
        }),
        prisma.income.groupBy({
          by: ["memberId"],
          where: { houseId, billingMonth, kind: "extra", isShared: false },
          _sum: { amount: true },
        }),
      ]);
    const extraByMember = new Map(
      extras.map((e) => [e.memberId, Number(e._sum.amount ?? 0)]),
    );

    const mappedMembers = members.map((m) => ({
      id: m.id,
      name: m.name,
      monthlyIncome: Number(m.monthlyIncome),
      extraIncome: extraByMember.get(m.id) ?? 0,
    }));

    const mappedExpenses = [
      ...expenses.map((e) => ({
        amount: Number(e.amount),
        paidByMemberId: e.paidByMemberId,
      })),
      ...familySubscriptions.map((s) => ({
        amount: Number(s.amount),
        paidByMemberId: s.ownerMemberId,
      })),
    ];

    const mappedDebts = sharedDebts.map((d) => ({ amount: Number(d.amount) }));

    const report = calculateProportions(
      mappedMembers,
      mappedExpenses,
      mappedDebts,
    );

    const adminMember = house.members[0];

    return {
      houseName: house.name,
      billingMonth,
      housePixAccount: {
        receiverName: adminMember?.name || "Conta da Casa",
        pixKey: adminMember?.pixKey || null,
      },
      ...report,
    };
  }
}
