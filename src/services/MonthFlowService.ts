import { fromCents, sumCents, toCents } from "../utils/invoice.js";
import { spentAmount } from "../utils/spending.js";
import { CreditCardService } from "./CreditCardService.js";
import { DebtService } from "./DebtService.js";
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

function byMonth<T>(items: T[], months: string[], monthOf: (item: T) => string) {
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
  subscriptions: ({ amount: unknown } & CardItem)[];
  cards: Awaited<ReturnType<CreditCardService["summary"]>> | null;
  incomes: Awaited<ReturnType<IncomeService["list"]>>;
  supplies: Awaited<ReturnType<SupplyService["listRows"]>>;
};

function remainingOf(data: MonthData, memberId: string) {
  const { cards } = data;
  const paidInCash = (item: CardItem) => item.creditCard?.memberId !== memberId;
  const income = total(
    data.incomes.filter((i) => i.kind !== "voucher"),
    (i) => i.amount,
  );
  const outflow =
    total(data.expenses.filter(paidInCash), (e) => e.amount) +
    total(
      data.debts.filter((d) => d.status !== "rolled_over" && paidInCash(d)),
      (d) => d.amount,
    ) +
    total(data.subscriptions.filter(paidInCash), (s) => s.amount) +
    total(
      data.supplies.filter((s) => s.isPurchased && s.paymentMethod === "cash"),
      spentAmount,
    ) +
    toCents(cards?.totalMonthlyPaid ?? 0);

  const cash = income - outflow;
  const cardLimit = toCents(cards?.totalCreditAvailable ?? 0);
  return {
    cash: fromCents(cash),
    cardLimit: fromCents(cardLimit),
    total: fromCents(cash + cardLimit),
  };
}

export class MonthFlowService {
  async list(houseId: string, memberId: string, months: string[]) {
    const [expenses, debts, subscriptions, cards, incomes, supplies] =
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
      return {
        month,
        ...data,
        supplies: data.supplies.map(toLegacySupply),
        remaining: remainingOf(data, memberId),
      };
    });
  }
}
