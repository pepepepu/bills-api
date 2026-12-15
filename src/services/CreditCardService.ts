import { prisma } from "../lib/prisma.js";
import {
  CreateCreditCardInput,
  CreateCreditCardPaymentInput,
  UpdateCreditCardInput,
} from "../schemas/creditCard.schema.js";
import {
  countMonths,
  dateInCycle,
  monthOfDate,
  toMonthKey,
} from "../utils/month.js";

export const creditCardSummarySelect = {
  id: true,
  bank: true,
  dueDay: true,
  memberId: true,
} as const;

type CardRow = Awaited<ReturnType<typeof prisma.creditCard.findFirstOrThrow>>;

type PaymentRow = Awaited<
  ReturnType<typeof prisma.creditCardPayment.findFirstOrThrow>
>;

type LinkedExpense = {
  id: string;
  creditCardId: string | null;
  title: string;
  amount: unknown;
  billingMonth: string;
  dueDate: Date | null;
  status: string;
  isShared: boolean;
};

type LinkedDebt = {
  id: string;
  creditCardId: string | null;
  title: string;
  amount: unknown;
  type: string;
  status: string;
  targetMonth: string;
  dueDate: Date | null;
  installmentNumber: number | null;
  installmentTotal: number | null;
  installmentGroupId: string | null;
};

type LinkedSubscription = {
  id: string;
  creditCardId: string | null;
  title: string;
  amount: unknown;
  type: string;
  billingDay: number;
  startMonth: string;
  endMonth: string | null;
};

const round = (n: number) => Math.round(n * 100) / 100;

const sum = (values: number[]) => round(values.reduce((a, b) => a + b, 0));

const monthKeyOf = (p: { year: number; month: number }) =>
  toMonthKey(p.year, p.month);

const serializePayment = (p: PaymentRow) => ({
  id: p.id,
  creditCardId: p.creditCardId,
  amount: Number(p.amount),
  month: p.month,
  year: p.year,
  billingMonth: monthKeyOf(p),
  paidAt: p.paidAt.toISOString(),
  note: p.note,
  createdAt: p.createdAt.toISOString(),
});

const isActiveIn = (s: LinkedSubscription, month: string) =>
  s.startMonth <= month && (!s.endMonth || s.endMonth >= month);

const subscriptionCharges = (
  s: LinkedSubscription,
  fromMonth: string,
  toMonth: string,
) => {
  const start = s.startMonth > fromMonth ? s.startMonth : fromMonth;
  const end = s.endMonth && s.endMonth < toMonth ? s.endMonth : toMonth;
  return countMonths(start, end);
};

export async function assertCreditCardOwner(
  houseId: string,
  memberId: string,
  creditCardId: string,
) {
  const card = await prisma.creditCard.findFirst({
    where: { id: creditCardId, houseId, memberId },
    select: { id: true },
  });
  if (!card) {
    throw new Error("Cartão de crédito não encontrado.");
  }
}

export async function resolveCreditCardId(
  houseId: string,
  memberId: string,
  next: string | null | undefined,
  current: string | null = null,
) {
  if (next === undefined) return undefined;
  if (next === null) return null;
  if (next !== current) {
    await assertCreditCardOwner(houseId, memberId, next);
  }
  return next;
}

export class CreditCardService {
  private async load(
    houseId: string,
    memberId: string,
    month: string,
    id?: string,
  ) {
    const byMonth = await this.loadMany(houseId, memberId, [month], id);
    return byMonth.get(month) ?? [];
  }

  /**
   * Cartões calculados para vários meses com uma leva só de consultas:
   * busca tudo até o último mês e separa o que vale para cada um.
   */
  private async loadMany(
    houseId: string,
    memberId: string,
    months: string[],
    id?: string,
  ) {
    const cards = await prisma.creditCard.findMany({
      where: { houseId, memberId, ...(id ? { id } : {}) },
      orderBy: { createdAt: "asc" },
    });

    if (id && cards.length === 0) {
      throw new Error("Cartão de crédito não encontrado.");
    }

    // Sem cartão não há o que somar: poupa as outras consultas.
    if (cards.length === 0) {
      return new Map(months.map((m) => [m, [] as ReturnType<CreditCardService["compute"]>[]]));
    }

    const ids = cards.map((c) => c.id);
    const month = [...months].sort()[months.length - 1];
    const [year, monthNumber] = month.split("-").map(Number);

    const [expenses, debts, subscriptions, payments, viewer] =
      await Promise.all([
        prisma.expense.findMany({
          where: { houseId, creditCardId: { in: ids }, billingMonth: { lte: month } },
          select: {
            id: true,
            creditCardId: true,
            title: true,
            amount: true,
            billingMonth: true,
            dueDate: true,
            status: true,
            isShared: true,
          },
          orderBy: { createdAt: "asc" },
        }),
        prisma.debt.findMany({
          where: {
            houseId,
            creditCardId: { in: ids },
            status: { not: "rolled_over" },
          },
          select: {
            id: true,
            creditCardId: true,
            title: true,
            amount: true,
            type: true,
            status: true,
            targetMonth: true,
            dueDate: true,
            installmentNumber: true,
            installmentTotal: true,
            installmentGroupId: true,
          },
          orderBy: [{ targetMonth: "asc" }, { installmentNumber: "asc" }],
        }),
        prisma.subscription.findMany({
          where: {
            houseId,
            creditCardId: { in: ids },
            startMonth: { lte: month },
          },
          select: {
            id: true,
            creditCardId: true,
            title: true,
            amount: true,
            type: true,
            billingDay: true,
            startMonth: true,
            endMonth: true,
          },
          orderBy: { billingDay: "asc" },
        }),
        prisma.creditCardPayment.findMany({
          where: {
            creditCardId: { in: ids },
            OR: [
              { year: { lt: year } },
              { year, month: { lte: monthNumber } },
            ],
          },
          orderBy: { paidAt: "asc" },
        }),
        prisma.member.findUnique({
          where: { id: memberId },
          select: { cycleStartDay: true },
        }),
      ]);

    const cycleStartDay = viewer?.cycleStartDay ?? 1;

    // Mesmos filtros das consultas acima, aplicados a cada mês.
    return new Map(
      months.map((m) => {
        const [y, mn] = m.split("-").map(Number);
        const monthExpenses = expenses.filter((e) => e.billingMonth <= m);
        const monthSubscriptions = subscriptions.filter(
          (s) => s.startMonth <= m,
        );
        const monthPayments = payments.filter(
          (p) => p.year < y || (p.year === y && p.month <= mn),
        );
        return [
          m,
          cards.map((card) =>
            this.compute(
              card,
              m,
              cycleStartDay,
              monthExpenses.filter((e) => e.creditCardId === card.id),
              debts.filter((d) => d.creditCardId === card.id),
              monthSubscriptions.filter((s) => s.creditCardId === card.id),
              monthPayments.filter((p) => p.creditCardId === card.id),
            ),
          ),
        ];
      }),
    );
  }

  /** Números de um cartão no mês (usado por loadMany). */
  compute(
    card: CardRow,
    month: string,
    cycleStartDay: number,
    expenses: LinkedExpense[],
    debts: LinkedDebt[],
    subscriptions: LinkedSubscription[],
    payments: PaymentRow[],
  ) {
    const startMonth = monthOfDate(card.createdAt);

    const groupStart = new Map<string, string>();
    for (const d of debts) {
      if (!d.installmentGroupId) continue;
      const known = groupStart.get(d.installmentGroupId);
      if (!known || d.targetMonth < known) {
        groupStart.set(d.installmentGroupId, d.targetMonth);
      }
    }

    const consumedExpenses = sum(
      expenses
        .filter((e) => e.billingMonth >= startMonth)
        .map((e) => Number(e.amount)),
    );

    const consumedDebts = sum(
      debts
        .filter((d) => {
          const start = d.installmentGroupId
            ? (groupStart.get(d.installmentGroupId) ?? d.targetMonth)
            : d.targetMonth;
          return d.targetMonth >= startMonth && start <= month;
        })
        .map((d) => Number(d.amount)),
    );

    const consumedSubscriptions = sum(
      subscriptions.map(
        (s) => Number(s.amount) * subscriptionCharges(s, startMonth, month),
      ),
    );

    const totalPaid = sum(payments.map((p) => Number(p.amount)));
    const limit = Number(card.limit);
    const initialUsedLimit = Number(card.initialUsedLimit);

    const usedLimit = Math.max(
      0,
      round(
        initialUsedLimit +
          consumedExpenses +
          consumedDebts +
          consumedSubscriptions -
          totalPaid,
      ),
    );

    const monthExpenses = expenses.filter((e) => e.billingMonth === month);
    const monthDebts = debts.filter((d) => d.targetMonth === month);
    const monthSubscriptions = subscriptions.filter((s) =>
      isActiveIn(s, month),
    );
    const monthPayments = payments.filter((p) => monthKeyOf(p) === month);

    const monthlyInvoice = sum([
      ...monthExpenses.map((e) => Number(e.amount)),
      ...monthDebts.map((d) => Number(d.amount)),
      ...monthSubscriptions.map((s) => Number(s.amount)),
    ]);
    const monthlyPaid = sum(monthPayments.map((p) => Number(p.amount)));

    return {
      id: card.id,
      memberId: card.memberId,
      bank: card.bank,
      limit,
      initialUsedLimit,
      closingDay: card.closingDay,
      dueDay: card.dueDay,
      createdAt: card.createdAt.toISOString(),
      updatedAt: card.updatedAt.toISOString(),
      billingMonth: month,
      dueDate: dateInCycle(month, card.dueDay, cycleStartDay).toISOString(),
      usedLimit,
      availableLimit: Math.max(0, round(limit - usedLimit)),
      overLimit: Math.max(0, round(usedLimit - limit)),
      monthlyInvoice,
      monthlyPaid,
      monthlyRemaining: Math.max(0, round(monthlyInvoice - monthlyPaid)),
      monthlyCommitment: Math.max(monthlyInvoice, monthlyPaid),
      items: {
        expenses: monthExpenses.map((e) => ({
          id: e.id,
          title: e.title,
          amount: Number(e.amount),
          billingMonth: e.billingMonth,
          dueDate: e.dueDate ? e.dueDate.toISOString() : null,
          status: e.status,
          isShared: e.isShared,
        })),
        debts: monthDebts.map((d) => ({
          id: d.id,
          title: d.title,
          amount: Number(d.amount),
          type: d.type,
          status: d.status,
          targetMonth: d.targetMonth,
          dueDate: d.dueDate ? d.dueDate.toISOString() : null,
          installmentNumber: d.installmentNumber,
          installmentTotal: d.installmentTotal,
        })),
        subscriptions: monthSubscriptions.map((s) => ({
          id: s.id,
          title: s.title,
          amount: Number(s.amount),
          type: s.type,
          billingDay: s.billingDay,
          startMonth: s.startMonth,
          endMonth: s.endMonth,
        })),
      },
      payments: monthPayments.map(serializePayment),
    };
  }

  async list(houseId: string, memberId: string, month: string) {
    return this.load(houseId, memberId, month);
  }

  async getById(houseId: string, memberId: string, id: string, month: string) {
    const [card] = await this.load(houseId, memberId, month, id);
    return card;
  }

  async summary(houseId: string, memberId: string, month: string) {
    const cards = await this.load(houseId, memberId, month);
    return this.summarize(cards, month);
  }

  /** summary() de vários meses de uma vez. */
  async summaries(houseId: string, memberId: string, months: string[]) {
    const byMonth = await this.loadMany(houseId, memberId, months);
    return new Map(
      months.map((m) => [m, this.summarize(byMonth.get(m) ?? [], m)]),
    );
  }

  private summarize(
    cards: ReturnType<CreditCardService["compute"]>[],
    month: string,
  ) {
    return {
      billingMonth: month,
      totalCreditLimit: sum(cards.map((c) => c.limit)),
      totalCreditUsed: sum(cards.map((c) => c.usedLimit)),
      totalCreditAvailable: sum(cards.map((c) => c.availableLimit)),
      totalMonthlyInvoice: sum(cards.map((c) => c.monthlyInvoice)),
      totalMonthlyPaid: sum(cards.map((c) => c.monthlyPaid)),
      totalMonthlyRemaining: sum(cards.map((c) => c.monthlyRemaining)),
      totalMonthlyCommitment: sum(cards.map((c) => c.monthlyCommitment)),
      cardsSummary: cards.map((c) => ({
        id: c.id,
        bank: c.bank,
        dueDay: c.dueDay,
        dueDate: c.dueDate,
        limit: c.limit,
        usedLimit: c.usedLimit,
        availableLimit: c.availableLimit,
        overLimit: c.overLimit,
        monthlyInvoice: c.monthlyInvoice,
        monthlyPaid: c.monthlyPaid,
        monthlyRemaining: c.monthlyRemaining,
        monthlyCommitment: c.monthlyCommitment,
      })),
      agenda: cards
        .filter((c) => c.monthlyInvoice > 0 || c.monthlyPaid > 0)
        .map((c) => ({
          type: "credit_card_invoice" as const,
          creditCardId: c.id,
          bank: c.bank,
          date: c.dueDate,
          invoice: c.monthlyInvoice,
          paid: c.monthlyPaid,
          remaining: c.monthlyRemaining,
          items: [
            ...c.items.expenses.map((e) => ({
              kind: "expense" as const,
              id: e.id,
              title: e.title,
              amount: e.amount,
            })),
            ...c.items.debts.map((d) => ({
              kind: "debt" as const,
              id: d.id,
              title: d.title,
              amount: d.amount,
            })),
            ...c.items.subscriptions.map((s) => ({
              kind: "subscription" as const,
              id: s.id,
              title: s.title,
              amount: s.amount,
            })),
          ],
        })),
      linkedItemIds: {
        expenses: cards.flatMap((c) => c.items.expenses.map((e) => e.id)),
        debts: cards.flatMap((c) => c.items.debts.map((d) => d.id)),
        subscriptions: cards.flatMap((c) =>
          c.items.subscriptions.map((s) => s.id),
        ),
      },
    };
  }

  async create(
    houseId: string,
    memberId: string,
    data: CreateCreditCardInput,
    month: string,
  ) {
    const card = await prisma.creditCard.create({
      data: {
        houseId,
        memberId,
        bank: data.bank,
        limit: data.limit,
        initialUsedLimit: data.initialUsedLimit,
        closingDay: data.closingDay,
        dueDay: data.dueDay,
      },
    });
    return this.getById(houseId, memberId, card.id, month);
  }

  async update(
    houseId: string,
    memberId: string,
    id: string,
    data: UpdateCreditCardInput,
    month: string,
  ) {
    await assertCreditCardOwner(houseId, memberId, id);
    await prisma.creditCard.update({
      where: { id },
      data: {
        ...(data.bank !== undefined ? { bank: data.bank } : {}),
        ...(data.limit !== undefined ? { limit: data.limit } : {}),
        ...(data.initialUsedLimit !== undefined
          ? { initialUsedLimit: data.initialUsedLimit }
          : {}),
        ...(data.closingDay !== undefined
          ? { closingDay: data.closingDay }
          : {}),
        ...(data.dueDay !== undefined ? { dueDay: data.dueDay } : {}),
      },
    });
    return this.getById(houseId, memberId, id, month);
  }

  async delete(houseId: string, memberId: string, id: string) {
    await assertCreditCardOwner(houseId, memberId, id);
    await prisma.$transaction([
      prisma.expense.updateMany({
        where: { creditCardId: id },
        data: { creditCardId: null },
      }),
      prisma.debt.updateMany({
        where: { creditCardId: id },
        data: { creditCardId: null },
      }),
      prisma.subscription.updateMany({
        where: { creditCardId: id },
        data: { creditCardId: null },
      }),
      prisma.creditCard.delete({ where: { id } }),
    ]);
    return { message: "Cartão de crédito excluído com sucesso." };
  }

  async addPayment(
    houseId: string,
    memberId: string,
    id: string,
    data: CreateCreditCardPaymentInput,
  ) {
    await assertCreditCardOwner(houseId, memberId, id);
    const payment = await prisma.creditCardPayment.create({
      data: {
        creditCardId: id,
        houseId,
        memberId,
        amount: data.amount,
        month: data.month,
        year: data.year,
        ...(data.paidAt ? { paidAt: new Date(data.paidAt) } : {}),
        note: data.note || null,
      },
    });
    const card = await this.getById(
      houseId,
      memberId,
      id,
      toMonthKey(data.year, data.month),
    );
    return { payment: serializePayment(payment), card };
  }

  async deletePayment(
    houseId: string,
    memberId: string,
    id: string,
    paymentId: string,
  ) {
    await assertCreditCardOwner(houseId, memberId, id);
    const payment = await prisma.creditCardPayment.findFirst({
      where: { id: paymentId, creditCardId: id, houseId },
    });
    if (!payment) {
      throw new Error("Pagamento não encontrado.");
    }
    await prisma.creditCardPayment.delete({ where: { id: paymentId } });
    const card = await this.getById(houseId, memberId, id, monthKeyOf(payment));
    return { message: "Pagamento estornado com sucesso.", card };
  }
}
