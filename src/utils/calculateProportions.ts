export interface MemberIncome {
  id: string;
  name: string;
  /** Renda fixa declarada no cadastro. */
  monthlyIncome: number;
  /** Entradas extras do mês (kind = "extra"), somadas à renda fixa. */
  extraIncome?: number;
}

export interface SharedExpense {
  amount: number;
  paidByMemberId: string | null;
}

export interface IndividualDebt {
  debtorMemberId: string;
  amount: number;
}

export interface MemberBalance {
  memberId: string;
  name: string;
  /** Renda considerada no rateio (fixa + extras). */
  monthlyIncome: number;
  baseIncome: number;
  extraIncome: number;
  incomeRatio: number;
  expectedShare: number;
  directPayments: number;
  debtsOwed: number;
  netBalance: number;
  status: "DEBTOR" | "CREDITOR" | "SETTLED";
}

export interface SettlementResult {
  totalHouseIncome: number;
  totalExpenses: number;
  totalIndividualDebts: number;
  balances: MemberBalance[];
}

export function calculateProportions(
  members: MemberIncome[],
  expenses: SharedExpense[],
  debts: IndividualDebt[],
): SettlementResult {
  const incomeOf = (m: MemberIncome) =>
    Number(m.monthlyIncome) + Number(m.extraIncome ?? 0);

  const totalHouseIncome = members.reduce((acc, m) => acc + incomeOf(m), 0);

  const totalExpenses = expenses.reduce((acc, e) => acc + Number(e.amount), 0);

  const totalIndividualDebts = debts.reduce(
    (acc, d) => acc + Number(d.amount),
    0,
  );

  const balances: MemberBalance[] = members.map((member) => {
    const income = incomeOf(member);
    const incomeRatio =
      totalHouseIncome > 0
        ? income / totalHouseIncome
        : 1 / (members.length || 1);

    const expectedShare = totalExpenses * incomeRatio;

    const directPayments = expenses
      .filter((e) => e.paidByMemberId === member.id)
      .reduce((acc, e) => acc + Number(e.amount), 0);

    const debtsOwed = debts
      .filter((d) => d.debtorMemberId === member.id)
      .reduce((acc, d) => acc + Number(d.amount), 0);

    const netBalance = directPayments - (expectedShare + debtsOwed);

    let status: "DEBTOR" | "CREDITOR" | "SETTLED" = "SETTLED";
    if (netBalance < -0.01) {
      status = "DEBTOR";
    } else if (netBalance > 0.01) {
      status = "CREDITOR";
    }

    return {
      memberId: member.id,
      name: member.name,
      monthlyIncome: Number(income.toFixed(2)),
      baseIncome: Number(Number(member.monthlyIncome).toFixed(2)),
      extraIncome: Number(Number(member.extraIncome ?? 0).toFixed(2)),
      incomeRatio: Number(incomeRatio.toFixed(4)),
      expectedShare: Number(expectedShare.toFixed(2)),
      directPayments: Number(directPayments.toFixed(2)),
      debtsOwed: Number(debtsOwed.toFixed(2)),
      netBalance: Number(netBalance.toFixed(2)),
      status,
    };
  });

  return {
    totalHouseIncome: Number(totalHouseIncome.toFixed(2)),
    totalExpenses: Number(totalExpenses.toFixed(2)),
    totalIndividualDebts: Number(totalIndividualDebts.toFixed(2)),
    balances,
  };
}
