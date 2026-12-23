import { prisma } from "../lib/prisma.js";
import {
  CreateCreditCardInput,
  CreateCreditCardPaymentInput,
  UpdateCreditCardInput,
} from "../schemas/creditCard.schema.js";
import {
  dateInCycle,
  invoiceMonthOf,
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
  createdAt: Date;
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
  createdAt: Date;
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
  /** Meses marcados como pagos: só eles entram na fatura. */
  payments: { billingMonth: string; paidAt: Date }[];
};

type LinkedSupply = {
  id: string;
  creditCardId: string | null;
  itemName: string;
  category: string;
  estimatedCost: unknown;
  actualCost: unknown;
  billingMonth: string;
  purchasedAt: Date | null;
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

const isActiveIn = (
  s: { startMonth: string; endMonth: string | null },
  month: string,
) => s.startMonth <= month && (!s.endMonth || s.endMonth >= month);

/** Assinatura só vira cobrança do cartão no mês em que foi marcada como paga. */
const isChargedIn = (s: LinkedSubscription, month: string) =>
  isActiveIn(s, month) && s.payments.some((p) => p.billingMonth === month);

type CardEntry = { month: string; at: Date; amount: number };

/**
 * Saldo devedor na ordem em que tudo foi lançado: gastos somam, pagamentos
 * abatem e o saldo nunca fica abaixo de zero. Assim, um pagamento só cobre o
 * que já estava lançado: o que passar disso não paga compras futuras.
 */
function runningBalance(
  initial: number,
  charges: CardEntry[],
  payments: CardEntry[],
) {
  return [...charges, ...payments.map((p) => ({ ...p, amount: -p.amount }))]
    .sort(
      (a, b) =>
        a.month.localeCompare(b.month) ||
        a.at.getTime() - b.at.getTime() ||
        b.amount - a.amount,
    )
    .reduce((owed, e) => Math.max(0, round(owed + e.amount)), initial);
}

const serializeSupply = (s: LinkedSupply) => ({
  id: s.id,
  title: s.itemName,
  amount: supplyCost(s),
  category: s.category,
  billingMonth: s.billingMonth,
});

const formatBRL = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    value,
  );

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

/** Valor de uma compra: o gasto real ou, sem ele, o previsto. */
export const supplyCost = (s: { actualCost: unknown; estimatedCost: unknown }) =>
  Number(s.actualCost) || Number(s.estimatedCost);

/**
 * O cartão pode ser de outro morador (conta da casa editada por outra pessoa).
 * Nesse caso as mensagens não mostram os valores do cartão.
 */
async function findHouseCard(houseId: string, creditCardId: string) {
  const card = await prisma.creditCard.findFirst({
    where: { id: creditCardId, houseId },
    select: { id: true, memberId: true, limit: true },
  });
  if (!card) {
    throw new Error("Cartão de crédito não encontrado.");
  }
  return card;
}

/**
 * Bloqueia conta, dívida ou compra maior que o limite livre do cartão no mês.
 * `ignoreIds`: itens já lançados que o novo valor substitui (edição).
 */
export async function assertCardLimit(
  houseId: string,
  viewerId: string,
  creditCardId: string,
  month: string,
  amount: number,
  ignoreIds: string[] = [],
) {
  const card = await findHouseCard(houseId, creditCardId);
  const available = await new CreditCardService().availableLimit(
    houseId,
    card.memberId,
    card.id,
    month,
    ignoreIds,
  );
  if (round(amount) <= available) return;
  throw new Error(
    card.memberId === viewerId
      ? `Limite insuficiente: o valor é ${formatBRL(amount)} e o cartão tem ${formatBRL(available)} disponível.`
      : "Limite insuficiente no cartão desta cobrança.",
  );
}

/**
 * Bloqueia a assinatura que não cabe no limite do cartão junto com as outras
 * já cadastradas nele (pagas ou não). Só somam as que cobram no mesmo mês:
 * vale o mês mais cheio dentro do período da nova.
 */
export async function assertCardFitsSubscription(
  houseId: string,
  viewerId: string,
  creditCardId: string,
  next: { amount: number; startMonth: string; endMonth: string | null },
  ignoreId?: string,
) {
  const card = await findHouseCard(houseId, creditCardId);
  const others = await prisma.subscription.findMany({
    where: {
      houseId,
      creditCardId,
      ...(ignoreId ? { id: { not: ignoreId } } : {}),
    },
    select: { amount: true, startMonth: true, endMonth: true },
  });

  // O total só sobe quando alguma começa: basta olhar esses meses.
  const months = [
    next.startMonth,
    ...others.map((s) => s.startMonth).filter((m) => isActiveIn(next, m)),
  ];
  const registered = Math.max(
    ...months.map((m) =>
      sum(others.filter((s) => isActiveIn(s, m)).map((s) => Number(s.amount))),
    ),
  );
  const limit = Number(card.limit);
  if (round(registered + next.amount) <= limit) return;
  throw new Error(
    card.memberId === viewerId
      ? `As assinaturas deste cartão já somam ${formatBRL(registered)} de ${formatBRL(limit)} de limite. Esta, de ${formatBRL(next.amount)}, não cabe.`
      : "Esta assinatura não cabe no limite do cartão.",
  );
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
    /** Itens que não contam no limite (ex.: a conta que está sendo editada). */
    ignoreIds: string[] = [],
  ) {
    const ignored = new Set(ignoreIds);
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

    const [expenses, debts, subscriptions, supplies, payments, viewer] =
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
            createdAt: true,
          },
          orderBy: { createdAt: "asc" },
        }),
        prisma.debt.findMany({
          where: {
            houseId,
            creditCardId: { in: ids },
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
            createdAt: true,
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
            payments: {
              where: { billingMonth: { lte: month } },
              select: { billingMonth: true, paidAt: true },
            },
          },
          orderBy: { billingDay: "asc" },
        }),
        // Item só planejado (não comprado) ainda não é gasto no cartão.
        prisma.supplyChecklist.findMany({
          where: {
            houseId,
            creditCardId: { in: ids },
            isPurchased: true,
            billingMonth: { lte: month },
          },
          select: {
            id: true,
            creditCardId: true,
            itemName: true,
            category: true,
            estimatedCost: true,
            actualCost: true,
            billingMonth: true,
            purchasedAt: true,
          },
          orderBy: { itemName: "asc" },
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

    // Item ignorado vale zero em vez de sumir: a parcela continua marcando o
    // começo da compra parcelada.
    const countedExpenses = expenses.map((e) =>
      ignored.has(e.id) ? { ...e, amount: 0 } : e,
    );
    const countedDebts = debts.map((d) =>
      ignored.has(d.id) ? { ...d, amount: 0 } : d,
    );
    const countedSupplies = supplies.filter((s) => !ignored.has(s.id));

    // Mesmos filtros das consultas acima, aplicados a cada mês.
    return new Map(
      months.map((m) => {
        const [y, mn] = m.split("-").map(Number);
        const monthExpenses = countedExpenses.filter((e) => e.billingMonth <= m);
        const monthSupplies = countedSupplies.filter((s) => s.billingMonth <= m);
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
              countedDebts.filter((d) => d.creditCardId === card.id),
              monthSubscriptions.filter((s) => s.creditCardId === card.id),
              monthSupplies.filter((s) => s.creditCardId === card.id),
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
    supplies: LinkedSupply[],
    payments: PaymentRow[],
  ) {
    const startMonth = monthOfDate(card.createdAt);

    // Parcela rolada não soma, mas ainda marca quando a compra começou: sem
    // isso, rolar a primeira parcela liberaria o limite da compra inteira.
    const activeDebts = debts.filter((d) => d.status !== "rolled_over");
    const groupStart = new Map<string, string>();
    for (const d of debts) {
      if (!d.installmentGroupId) continue;
      const known = groupStart.get(d.installmentGroupId);
      if (!known || d.targetMonth < known) {
        groupStart.set(d.installmentGroupId, d.targetMonth);
      }
    }

    const invoiceMonth = (s: LinkedSupply) =>
      invoiceMonthOf(s.billingMonth, s.purchasedAt, card, cycleStartDay);

    // `month` é o da fatura; `limitMonth`, o mês em que ocupa o limite.
    const charges = [
      ...expenses.map((e) => ({
        month: e.billingMonth,
        limitMonth: e.billingMonth,
        at: e.createdAt,
        amount: Number(e.amount),
      })),
      // Compra parcelada ocupa o limite inteiro desde a primeira parcela.
      ...activeDebts.map((d) => {
        const start =
          (d.installmentGroupId && groupStart.get(d.installmentGroupId)) ||
          d.targetMonth;
        return {
          month: d.targetMonth,
          limitMonth: start < startMonth ? startMonth : start,
          at: d.createdAt,
          amount: Number(d.amount),
        };
      }),
      ...subscriptions.flatMap((s) =>
        s.payments
          .filter((p) => isActiveIn(s, p.billingMonth))
          .map((p) => ({
            month: p.billingMonth,
            limitMonth: p.billingMonth,
            at: p.paidAt,
            amount: Number(s.amount),
          })),
      ),
      // Ocupa o limite na hora; a fatura depende do dia de fechamento.
      ...supplies.map((s) => ({
        month: invoiceMonth(s),
        limitMonth: s.billingMonth,
        at: s.purchasedAt ?? card.createdAt,
        amount: supplyCost(s),
      })),
    ];
    const paid = payments.map((p) => ({
      month: monthKeyOf(p),
      at: p.createdAt,
      amount: Number(p.amount),
    }));

    const limit = Number(card.limit);
    const initialUsedLimit = Number(card.initialUsedLimit);
    const usedLimit = runningBalance(
      initialUsedLimit,
      charges
        .filter((c) => c.month >= startMonth && c.limitMonth <= month)
        .map((c) => ({ ...c, month: c.limitMonth })),
      paid,
    );
    // Falta pagar da fatura do mês, também na ordem dos lançamentos. Nunca mais
    // que o devido no cartão: a compra pode ter sido paga antes de fechar.
    const monthlyRemaining = Math.min(
      usedLimit,
      runningBalance(
        0,
        charges.filter((c) => c.month === month),
        paid.filter((p) => p.month === month),
      ),
    );

    const monthExpenses = expenses.filter((e) => e.billingMonth === month);
    const monthDebts = activeDebts.filter((d) => d.targetMonth === month);
    const monthSubscriptions = subscriptions.filter((s) =>
      isChargedIn(s, month),
    );
    const monthSupplies = supplies.filter((s) => invoiceMonth(s) === month);
    const nextSupplies = supplies.filter((s) => invoiceMonth(s) > month);
    const monthPayments = payments.filter((p) => monthKeyOf(p) === month);

    const monthlyInvoice = sum([
      ...monthExpenses.map((e) => Number(e.amount)),
      ...monthDebts.map((d) => Number(d.amount)),
      ...monthSubscriptions.map((s) => Number(s.amount)),
      ...monthSupplies.map(supplyCost),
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
      monthlyRemaining,
      monthlyCommitment: round(monthlyPaid + monthlyRemaining),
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
        supplies: monthSupplies.map(serializeSupply),
      },
      /** Compras de depois do fechamento: entram na fatura seguinte. */
      nextInvoiceSupplies: nextSupplies.map(serializeSupply),
      payments: monthPayments.map(serializePayment),
    };
  }

  /** Com onlyAvailable, só os cartões que ainda têm limite no mês. */
  async list(
    houseId: string,
    memberId: string,
    month: string,
    onlyAvailable = false,
  ) {
    const cards = await this.load(houseId, memberId, month);
    return onlyAvailable ? cards.filter((c) => c.availableLimit > 0) : cards;
  }

  /** Limite livre do cartão no mês, sem contar os itens de `ignoreIds`. */
  async availableLimit(
    houseId: string,
    ownerId: string,
    id: string,
    month: string,
    ignoreIds: string[],
  ) {
    const byMonth = await this.loadMany(
      houseId,
      ownerId,
      [month],
      id,
      ignoreIds,
    );
    return byMonth.get(month)?.[0]?.availableLimit ?? 0;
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
            ...c.items.supplies.map((s) => ({
              kind: "supply" as const,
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
        supplies: cards.flatMap((c) => c.items.supplies.map((s) => s.id)),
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
      // Sem o cartão, a compra volta a contar como dinheiro.
      prisma.supplyChecklist.updateMany({
        where: { creditCardId: id },
        data: { creditCardId: null, paymentMethod: "cash" },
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
