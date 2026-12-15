import { CreditCardService } from "./CreditCardService.js";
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
        supplyService.list(houseId, months),
      ]);

    const expensesBy = byMonth(expenses, months, (e) => e.billingMonth);
    const debtsBy = byMonth(debts, months, (d) => d.targetMonth);
    const incomesBy = byMonth(incomes, months, (i) => i.billingMonth);
    const suppliesBy = byMonth(supplies, months, (s) => s.billingMonth);

    return months.map((month) => ({
      month,
      expenses: expensesBy.get(month) ?? [],
      debts: debtsBy.get(month) ?? [],
      subscriptions: subscriptions.get(month) ?? [],
      cards: cards?.get(month) ?? null,
      incomes: incomesBy.get(month) ?? [],
      supplies: suppliesBy.get(month) ?? [],
    }));
  }
}
