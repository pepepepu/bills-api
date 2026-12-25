import { fromCents, sumCents, toCents } from "../utils/invoice.js";
import { spentAmount } from "../utils/spending.js";
import { CreditCardService } from "./CreditCardService.js";
import { DebtService } from "./DebtService.js";
import { type MemberIncome, monthlyIncomes, shareOf } from "./houseShares.js";
import { ExpenseService } from "./ExpenseService.js";
import { IncomeService } from "./IncomeService.js";
import { SubscriptionService } from "./SubscriptionService.js";
import { SupplyService, toLegacySupply } from "./SupplyService.js";

const expenseService = new ExpenseService();
const debtService = new DebtService();
const subscriptionService = new SubscriptionService();
const incomeService = new IncomeService();
const supplyService = new SupplyService();
const creditCardService = new CreditCardService();

function byMonth<T>(
  items: T[],
  months: string[],
  monthOf: (item: T) => string,
) {
  const groups = new Map<string, T[]>(months.map((m) => [m, []]));
  for (const item of items) groups.get(monthOf(item))?.push(item);
  return groups;
}

const total = <T>(items: T[], amountOf: (item: T) => unknown) =>
  sumCents(items.map((item) => toCents(amountOf(item))));

type CardItem = { creditCard?: { memberId: string } | null };

type MonthData = {
  expenses: Awaited<ReturnType<ExpenseService["list"]>>;
  debts: Awaited<ReturnType<DebtService["list"]>>;
  subscriptions: ({ amount: unknown; type: string } & CardItem)[];
  cards: Awaited<ReturnType<CreditCardService["summary"]>> | null;
  incomes: Awaited<ReturnType<IncomeService["list"]>>;
  supplies: Awaited<ReturnType<SupplyService["listRows"]>>;
  members: MemberIncome[];
};

function remainingOf(data: MonthData, memberId: string) {
  const { cards, members } = data;
  const inCash = <T extends CardItem>(items: T[]) =>
    items.filter((item) => !item.creditCard);
  const ownPart = <T>(
    items: T[],
    amountOf: (item: T) => unknown,
    isShared: (item: T) => boolean,
  ) =>
    total(
      items.filter((item) => !isShared(item)),
      amountOf,
    ) + shareOf(members, memberId, total(items.filter(isShared), amountOf));

  const income = total(
    data.incomes.filter((i) => i.kind !== "voucher"),
    (i) => i.amount,
  );
  const expenses = ownPart(
    inCash(data.expenses),
    (e) => e.amount,
    (e) => e.isShared,
  );
  const debts = ownPart(
    inCash(data.debts).filter((d) => d.status !== "rolled_over"),
    (d) => d.amount,
    (d) => d.type === "family",
  );
  const subscriptions = ownPart(
    inCash(data.subscriptions),
    (s) => s.amount,
    (s) => s.type === "family",
  );
  const spendings = ownPart(
    data.supplies.filter((s) => s.isPurchased && s.paymentMethod === "cash"),
    spentAmount,
    (s) => s.isShared,
  );
  const borrowed = toCents(cards?.totalMonthlyPaidBorrowed ?? 0);
  const invoices = toCents(cards?.totalMonthlyPaid ?? 0) - borrowed;
  const outflow = expenses + debts + subscriptions + spendings + invoices;

  const cash = income - outflow;
  const cardLimit = toCents(cards?.totalCreditAvailable ?? 0);
  return {
    cash: fromCents(cash),
    cardLimit: fromCents(cardLimit),
    total: fromCents(cash + cardLimit),
    income: fromCents(income),
    outflow: {
      expenses: fromCents(expenses),
      debts: fromCents(debts),
      subscriptions: fromCents(subscriptions),
      spendings: fromCents(spendings),
      invoices: fromCents(invoices),
      total: fromCents(outflow),
    },
    openInvoice: fromCents(toCents(cards?.totalMonthlyRemaining ?? 0)),
    borrowedPayments: fromCents(borrowed),
    houseShare: shareOf(members, memberId, 1_000_000) / 1_000_000,
  };
}

export class MonthFlowService {
  async list(houseId: string, memberId: string, months: string[]) {
    const [expenses, debts, subscriptions, cards, incomes, supplies, members] =
      await Promise.all([
        expenseService.list(houseId, memberId, months),
        debtService.list(houseId, memberId, months),
        subscriptionService.listForMonths(houseId, memberId, months),
        creditCardService
          .summaries(houseId, memberId, months)
          .catch((error) => {
            console.error(error);
            return null;
          }),
        incomeService.list(houseId, memberId, months, "available"),
        supplyService.listRows(houseId, memberId, months),
        monthlyIncomes(houseId, months),
      ]);

    const expensesBy = byMonth(expenses, months, (e) => e.billingMonth);
    const debtsBy = byMonth(debts, months, (d) => d.targetMonth);
    const incomesBy = byMonth(incomes, months, (i) => i.billingMonth);
    const suppliesBy = byMonth(supplies, months, (s) => s.billingMonth);

    return months.map((month) => {
      const data = {
        expenses: expensesBy.get(month) ?? [],
        debts: debtsBy.get(month) ?? [],
        subscriptions: subscriptions.get(month) ?? [],
        cards: cards?.get(month) ?? null,
        incomes: incomesBy.get(month) ?? [],
        supplies: suppliesBy.get(month) ?? [],
      };
      const incomesOfMonth = members.get(month) ?? [];
      return {
        month,
        ...data,
        supplies: data.supplies.map(toLegacySupply),
        remaining: remainingOf({ ...data, members: incomesOfMonth }, memberId),
      };
    });
  }
}
