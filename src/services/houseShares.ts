import { prisma } from "../lib/prisma.js";
import { distributeCents, toCents } from "../utils/invoice.js";

export async function monthlyIncomes(houseId: string, months: string[]) {
  const [members, extras] = await Promise.all([
    prisma.member.findMany({
      where: { houseId },
      select: { id: true, name: true, pixKey: true, monthlyIncome: true },
      orderBy: { id: "asc" },
    }),
    prisma.income.groupBy({
      by: ["memberId", "billingMonth"],
      where: {
        houseId,
        billingMonth: { in: months },
        kind: "extra",
        isShared: false,
      },
      _sum: { amount: true },
    }),
  ]);
  return new Map(
    months.map((month) => [
      month,
      members.map(({ monthlyIncome, ...member }) => {
        const extra = extras.find(
          (e) => e.memberId === member.id && e.billingMonth === month,
        );
        const baseCents = toCents(monthlyIncome);
        const extraCents = toCents(extra?._sum.amount ?? 0);
        return {
          ...member,
          baseCents,
          extraCents,
          incomeCents: baseCents + extraCents,
        };
      }),
    ]),
  );
}

export type MemberIncome = {
  id: string;
  name: string;
  pixKey: string | null;
  baseCents: number;
  extraCents: number;
  incomeCents: number;
};

export function shareOf(
  members: MemberIncome[],
  memberId: string,
  totalCents: number,
) {
  const shares = distributeCents(
    totalCents,
    members.map((m) => m.incomeCents),
  );
  return shares[members.findIndex((m) => m.id === memberId)] ?? totalCents;
}
