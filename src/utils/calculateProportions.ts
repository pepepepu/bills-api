import { distributeCents, sumCents } from "./invoice.js";

type Member = { id: string; incomeCents: number };

type SharedItem = { cents: number; paidByMemberId: string | null };

export type BalanceStatus = "DEBTOR" | "CREDITOR" | "SETTLED";

const statusOf = (cents: number): BalanceStatus => {
  if (cents < 0) return "DEBTOR";
  return cents > 0 ? "CREDITOR" : "SETTLED";
};

export function calculateProportions(
  members: Member[],
  expenses: SharedItem[],
  debts: SharedItem[],
) {
  const weights = members.map((m) => m.incomeCents);
  const totalIncome = sumCents(weights);
  const totalExpenses = sumCents(expenses.map((e) => e.cents));
  const totalDebts = sumCents(debts.map((d) => d.cents));
  const expenseShares = distributeCents(totalExpenses, weights);
  const debtShares = distributeCents(totalDebts, weights);

  const balances = members.map((member, index) => {
    const paid = sumCents(
      [...expenses, ...debts]
        .filter((item) => item.paidByMemberId === member.id)
        .map((item) => item.cents),
    );
    const net = paid - expenseShares[index] - debtShares[index];
    return {
      memberId: member.id,
      incomeRatio: Number(
        (totalIncome > 0
          ? member.incomeCents / totalIncome
          : 1 / members.length
        ).toFixed(4),
      ),
      expectedShare: expenseShares[index],
      directPayments: paid,
      debtsOwed: debtShares[index],
      netBalance: net,
      status: statusOf(net),
    };
  });

  return { totalExpenses, totalDebts, balances };
}

export function settlementTransfers(
  balances: { memberId: string; netBalance: number }[],
) {
  const creditors = balances
    .filter((b) => b.netBalance > 0)
    .map((b) => ({ id: b.memberId, cents: b.netBalance }));
  const transfers: {
    fromMemberId: string;
    toMemberId: string | null;
    cents: number;
  }[] = [];

  for (const debtor of balances.filter((b) => b.netBalance < 0)) {
    let left = -debtor.netBalance;
    for (const creditor of creditors) {
      const cents = Math.min(left, creditor.cents);
      if (cents === 0) continue;
      creditor.cents -= cents;
      left -= cents;
      transfers.push({
        fromMemberId: debtor.memberId,
        toMemberId: creditor.id,
        cents,
      });
    }
    if (left > 0) {
      transfers.push({
        fromMemberId: debtor.memberId,
        toMemberId: null,
        cents: left,
      });
    }
  }
  return transfers;
}
