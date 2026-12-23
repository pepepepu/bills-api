import { CreditCardService, supplyCost } from "./CreditCardService.js";
import { DebtService } from "./DebtService.js";
import { ExpenseService } from "./ExpenseService.js";
import { IncomeService } from "./IncomeService.js";
import { SubscriptionService } from "./SubscriptionService.js";
import { SupplyService } from "./SupplyService.js";

const expenseService = new ExpenseService();
const debtService = new DebtService();
const subscriptionService = new SubscriptionService();
const incomeService = new IncomeService();
const supplyService = new SupplyService();
const creditCardService = new CreditCardService();

/** Agrupa uma lista pelo mês de cada item. */
function byMonth<T>(items: T[], months: string[], monthOf: (item: T) => string) {
  const groups = new Map<string, T[]>(months.map((m) => [m, []]));
  for (const item of items) groups.get(monthOf(item))?.push(item);
  return groups;
}

const round = (n: number) => Math.round(n * 100) / 100;

const total = <T>(items: T[], amountOf: (item: T) => unknown) =>
  items.reduce((acc, item) => acc + Number(amountOf(item)), 0);

type MonthData = {
  expenses: Awaited<ReturnType<ExpenseService["list"]>>;
  debts: Awaited<ReturnType<DebtService["list"]>>;
  subscriptions: { id: string; amount: unknown }[];
  cards: Awaited<ReturnType<CreditCardService["summary"]>> | null;
  incomes: Awaited<ReturnType<IncomeService["list"]>>;
  supplies: Awaited<ReturnType<SupplyService["list"]>>;
};

/**
 * "Restante do mês": dinheiro (entradas sem vales − saídas do mês e
 * pagamentos de fatura) e limite livre dos cartões, separados e somados. Gasto
 * no cartão desconta só do limite: o dinheiro sai quando a fatura é paga.
 */
function remainingOf(data: MonthData) {
  const { cards } = data;
  const linked = new Set([
    ...(cards?.linkedItemIds.expenses ?? []),
    ...(cards?.linkedItemIds.debts ?? []),
    ...(cards?.linkedItemIds.subscriptions ?? []),
  ]);
  const income = total(
    data.incomes.filter((i) => i.kind !== "voucher"),
    (i) => i.amount,
  );
  const outflow =
    total(data.expenses.filter((e) => !linked.has(e.id)), (e) => e.amount) +
    total(
      data.debts.filter((d) => d.status !== "rolled_over" && !linked.has(d.id)),
      (d) => d.amount,
    ) +
    total(data.subscriptions.filter((s) => !linked.has(s.id)), (s) => s.amount) +
    total(
      data.supplies.filter((s) => s.isPurchased && s.paymentMethod === "cash"),
      supplyCost,
    ) +
    (cards?.totalMonthlyPaid ?? 0);

  const cash = round(income - outflow);
  const cardLimit = cards?.totalCreditAvailable ?? 0;
  return { cash, cardLimit, total: round(cash + cardLimit) };
}

/**
 * Tudo o que a Home e as Previsões precisam de vários meses, numa resposta só.
 * Cada mês vem com o mesmo formato das rotas de sempre (GET /expenses,
 * /debts, /subscriptions, /credit-cards/summary, /incomes?scope=available e
 * /supplies), então o front monta as contas igual fazia antes.
 */
export class MonthFlowService {
  async list(houseId: string, memberId: string, months: string[]) {
    const [expenses, debts, subscriptions, cards, incomes, supplies] =
      await Promise.all([
        expenseService.list(houseId, memberId, months),
        debtService.list(houseId, memberId, months),
        subscriptionService.listForMonths(houseId, memberId, months),
        // Igual ao front antes: se o cálculo dos cartões falhar, segue sem eles.
        creditCardService
          .summaries(houseId, memberId, months)
          .catch((error) => {
            console.error(error);
            return null;
          }),
        incomeService.list(houseId, memberId, months, "available"),
        supplyService.list(houseId, memberId, months),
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
      return { month, ...data, remaining: remainingOf(data) };
    });
  }
}
