import type { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import {
  type Database,
  type Transaction,
  inTransaction,
  lockCards,
} from "../lib/transaction.js";
import {
  CreateCreditCardInput,
  CreateCreditCardPaymentInput,
  UpdateCreditCardInput,
} from "../schemas/creditCard.schema.js";
import {
  type PaymentExcess,
  allocatePayments,
  fromCents,
  invoiceStatus,
  subscriptionCharges,
  sumCents,
  toCents,
} from "../utils/invoice.js";
import { HttpError } from "../utils/httpError.js";
import {
  currentCycleMonth,
  cycleMonthOf,
  cycleMonthOfDay,
  dayKey,
  invoiceCycleOf,
  invoiceMonthOf,
  invoiceMonthOfDay,
  localDayKey,
  shiftMonth,
  toMonthKey,
} from "../utils/month.js";
import { noonOfDay, spentAmount, spentDay } from "../utils/spending.js";
import { invoiceStatement } from "./invoiceStatement.js";

export const creditCardSummarySelect = {
  id: true,
  bank: true,
  dueDay: true,
  memberId: true,
} as const;

type CardRow = Awaited<ReturnType<typeof prisma.creditCard.findFirstOrThrow>>;

const paymentInclude = {
  linkedDebt: {
    select: {
      id: true,
      title: true,
      creditorName: true,
      dueDate: true,
      status: true,
    },
  },
} as const;

type PaymentRow = Prisma.CreditCardPaymentGetPayload<{
  include: typeof paymentInclude;
}>;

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
  createdAt: Date;
  cardLinkedAt: Date | null;
  payments: { billingMonth: string; paidAt: Date }[];
  charges: {
    billingMonth: string;
    amount: unknown;
    chargedOn: Date;
    creditCardId: string | null;
    automatic: boolean;
  }[];
};

type LinkedSupply = {
  id: string;
  creditCardId: string | null;
  itemName: string;
  spendingCategory: string;
  amount: unknown;
  billingMonth: string;
  spentAt: Date | null;
};

const sum = (values: unknown[]) => fromCents(sumCents(values.map(toCents)));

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
  source: p.source,
  excess: p.excess,
  linkedDebtId: p.linkedDebtId,
  linkedDebt: p.linkedDebt && {
    ...p.linkedDebt,
    dueDate: p.linkedDebt.dueDate?.toISOString() ?? null,
  },
  createdAt: p.createdAt.toISOString(),
});

const isActiveIn = (
  s: { startMonth: string; endMonth: string | null },
  month: string,
) => s.startMonth <= month && (!s.endMonth || s.endMonth >= month);

const serializeSupply = (s: LinkedSupply) => ({
  id: s.id,
  title: s.itemName,
  amount: spentAmount(s),
  category: s.spendingCategory,
  spendingCategory: s.spendingCategory,
  spentAt: spentDay(s),
  billingMonth: s.billingMonth,
});

const openInvoiceOf = (invoice: InvoiceDetails) => ({
  billingMonth: invoice.billingMonth,
  cycleStart: invoice.cycleStart,
  cycleEnd: invoice.cycleEnd,
  dueDate: invoice.dueDate,
  status: invoice.status,
  total: invoice.monthlyInvoice,
  paid: invoice.monthlyPaid,
  remaining: invoice.monthlyRemaining,
  creditCarriedIn: invoice.creditCarriedIn,
  excessDefault: invoice.excessDefault,
  items: invoice.items,
});

export const formatBRL = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    value,
  );

export async function assertCreditCardOwner(
  houseId: string,
  memberId: string,
  creditCardId: string,
  db: Database = prisma,
) {
  const card = await db.creditCard.findFirst({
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
  db: Database = prisma,
) {
  if (next === undefined) return undefined;
  if (next === null) return null;
  if (next !== current) {
    await assertCreditCardOwner(houseId, memberId, next, db);
    const archived = await db.creditCard.findFirst({
      where: { id: next, houseId, isArchived: true },
      select: { id: true },
    });
    if (archived) throw new HttpError(400, "Este cartão está arquivado.");
  }
  return next;
}

async function findHouseCard(
  houseId: string,
  creditCardId: string,
  db: Database = prisma,
) {
  const card = await db.creditCard.findFirst({
    where: { id: creditCardId, houseId },
    select: { id: true, memberId: true, limit: true },
  });
  if (!card) {
    throw new Error("Cartão de crédito não encontrado.");
  }
  return card;
}

export async function assertCardLimit(
  houseId: string,
  viewerId: string,
  creditCardId: string,
  month: string,
  amount: number,
  ignoreIds: string[] = [],
  db: Database = prisma,
) {
  const card = await findHouseCard(houseId, creditCardId, db);
  const available = await new CreditCardService(db).availableLimit(
    houseId,
    card.memberId,
    card.id,
    month,
    ignoreIds,
  );
  if (toCents(amount) <= toCents(available)) return;
  throw new Error(
    card.memberId === viewerId
      ? `Limite insuficiente: o valor é ${formatBRL(amount)} e o cartão tem ${formatBRL(available)} disponível.`
      : "Limite insuficiente no cartão desta cobrança.",
  );
}

export async function assertCardFitsSubscription(
  houseId: string,
  viewerId: string,
  creditCardId: string,
  next: { amount: number; startMonth: string; endMonth: string | null },
  ignoreId?: string,
  db: Database = prisma,
) {
  const card = await findHouseCard(houseId, creditCardId, db);
  const others = await db.subscription.findMany({
    where: {
      houseId,
      creditCardId,
      ...(ignoreId ? { id: { not: ignoreId } } : {}),
    },
    select: { amount: true, startMonth: true, endMonth: true },
  });

  const months = [
    next.startMonth,
    ...others.map((s) => s.startMonth).filter((m) => isActiveIn(next, m)),
  ];
  const registered = Math.max(
    ...months.map((m) =>
      sum(others.filter((s) => isActiveIn(s, m)).map((s) => s.amount)),
    ),
  );
  const limit = Number(card.limit);
  if (toCents(registered) + toCents(next.amount) <= toCents(limit)) return;
  throw new Error(
    card.memberId === viewerId
      ? `As assinaturas deste cartão já somam ${formatBRL(registered)} de ${formatBRL(limit)} de limite. Esta, de ${formatBRL(next.amount)}, não cabe.`
      : "Esta assinatura não cabe no limite do cartão.",
  );
}

export class CreditCardService {
  constructor(private readonly db: Database = prisma) {}

  private async load(
    houseId: string,
    memberId: string,
    month?: string,
    id?: string,
  ) {
    const target = month ?? (await this.monthOf(memberId));
    const byMonth = await this.loadMany(houseId, memberId, [target], id);
    return byMonth.get(target) ?? [];
  }

  private async monthOf(memberId: string) {
    const member = await this.db.member.findUnique({
      where: { id: memberId },
      select: { cycleStartDay: true },
    });
    return currentCycleMonth(member?.cycleStartDay);
  }

  private async loadMany(
    houseId: string,
    memberId: string,
    months: string[],
    id?: string,
    ignoreIds: string[] = [],
    projectsLimit = false,
  ) {
    const ignored = new Set(ignoreIds);
    const cards = await this.db.creditCard.findMany({
      where: { houseId, memberId, ...(id ? { id } : {}) },
      orderBy: { createdAt: "asc" },
    });

    if (id && cards.length === 0) {
      throw new Error("Cartão de crédito não encontrado.");
    }

    if (cards.length === 0) {
      return new Map(
        months.map((m) => [
          m,
          [] as CardInvoice[],
        ]),
      );
    }

    const ids = cards.map((c) => c.id);

    const [expenses, debts, subscriptions, supplies, payments, viewer] =
      await Promise.all([
        this.db.expense.findMany({
          where: { houseId, creditCardId: { in: ids } },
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
        this.db.debt.findMany({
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
        this.db.subscription.findMany({
          where: {
            houseId,
            OR: [
              { creditCardId: { in: ids } },
              { charges: { some: { creditCardId: { in: ids } } } },
            ],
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
            createdAt: true,
            cardLinkedAt: true,
            payments: {
              select: { billingMonth: true, paidAt: true },
            },
            charges: {
              select: {
                billingMonth: true,
                amount: true,
                chargedOn: true,
                creditCardId: true,
                automatic: true,
              },
            },
          },
          orderBy: { billingDay: "asc" },
        }),
        this.db.supplyChecklist.findMany({
          where: {
            houseId,
            creditCardId: { in: ids },
            isPurchased: true,
          },
          select: {
            id: true,
            creditCardId: true,
            itemName: true,
            spendingCategory: true,
            amount: true,
            billingMonth: true,
            spentAt: true,
          },
          orderBy: { itemName: "asc" },
        }),
        this.db.creditCardPayment.findMany({
          where: { creditCardId: { in: ids } },
          include: paymentInclude,
          orderBy: [{ paidAt: "asc" }, { createdAt: "asc" }, { id: "asc" }],
        }),
        this.db.member.findUnique({
          where: { id: memberId },
          select: { cycleStartDay: true },
        }),
      ]);

    const cycleStartDay = viewer?.cycleStartDay ?? 1;

    const countedExpenses = expenses.map((e) =>
      ignored.has(e.id) ? { ...e, amount: 0 } : e,
    );
    const countedDebts = debts.map((d) =>
      ignored.has(d.id) ? { ...d, amount: 0 } : d,
    );
    const countedSupplies = supplies.filter((s) => !ignored.has(s.id));

    const today = localDayKey(new Date());

    const byCard = cards.map((card) => {
      const linked = <T extends { creditCardId: string | null }>(items: T[]) =>
        items.filter((item) => item.creditCardId === card.id);
      const invoiceOf = (month: string) =>
        this.compute(
          card,
          month,
          cycleStartDay,
          linked(countedExpenses),
          linked(countedDebts),
          subscriptions.filter(
            (s) =>
              s.creditCardId === card.id ||
              s.charges.some((c) => c.creditCardId === card.id),
          ),
          linked(countedSupplies),
          linked(payments),
          today,
          projectsLimit,
        );
      const openInvoice = openInvoiceOf(
        invoiceOf(invoiceMonthOfDay(today, card, cycleStartDay)),
      );
      return new Map(
        months.map((m) => [m, { ...invoiceOf(m), openInvoice }]),
      );
    });

    return new Map(
      months.map((m) => [
        m,
        byCard.flatMap((invoices) => invoices.get(m) ?? []),
      ]),
    );
  }

  compute(
    card: CardRow,
    month: string,
    cycleStartDay: number,
    expenses: LinkedExpense[],
    debts: LinkedDebt[],
    subscriptions: LinkedSubscription[],
    supplies: LinkedSupply[],
    payments: PaymentRow[],
    today: string,
    projectsLimit: boolean,
  ) {
    const startMonth = cycleMonthOf(card.createdAt, cycleStartDay);
    const currentMonth = cycleMonthOfDay(today, cycleStartDay);
    const horizon = month > currentMonth ? month : currentMonth;
    const limitMonth = projectsLimit ? horizon : currentMonth;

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
      invoiceMonthOf(s.billingMonth, spentDay(s), card, cycleStartDay);

    const datedMonth = (billingMonth: string, dueDate: Date | null) =>
      dueDate
        ? invoiceMonthOfDay(dayKey(dueDate), card, cycleStartDay)
        : billingMonth;
    const expenseMonth = (e: LinkedExpense) =>
      datedMonth(e.billingMonth, e.dueDate);
    const debtMonth = (d: LinkedDebt) => datedMonth(d.targetMonth, d.dueDate);
    const earliest = (a: string, b: string) => (a < b ? a : b);

    const recurring = subscriptions.flatMap((s) =>
      subscriptionCharges(s, card, horizon, cycleStartDay, today).map((c) => ({
        ...c,
        subscription: s,
      })),
    );

    const charges = [
      ...expenses.map((e) => ({
        month: expenseMonth(e),
        since: e.billingMonth,
        limitMonth: earliest(e.billingMonth, expenseMonth(e)),
        cents: toCents(e.amount),
        usesLimit: true,
      })),
      ...activeDebts.map((d) => {
        const start =
          (d.installmentGroupId && groupStart.get(d.installmentGroupId)) ||
          d.targetMonth;
        return {
          month: debtMonth(d),
          since: d.targetMonth,
          limitMonth: earliest(
            start < startMonth ? startMonth : start,
            debtMonth(d),
          ),
          cents: toCents(d.amount),
          usesLimit: true,
        };
      }),
      ...recurring.map((c) => ({
        month: c.invoiceMonth,
        since: c.billingMonth,
        limitMonth: earliest(c.billingMonth, c.invoiceMonth),
        cents: toCents(c.amount),
        usesLimit: c.charged,
      })),
      ...supplies.map((s) => ({
        month: invoiceMonth(s),
        since: invoiceMonth(s),
        limitMonth: s.billingMonth,
        cents: toCents(spentAmount(s)),
        usesLimit: true,
      })),
    ];
    const ledger = charges.filter((c) => c.since >= startMonth);

    const limit = toCents(card.limit);
    const opening = toCents(card.initialUsedLimit);
    const invoiceStart = (m: string) =>
      dayKey(invoiceCycleOf(m, card, cycleStartDay).cycleStart);
    const excessOf = (m: string): PaymentExcess =>
      opening === 0 && invoiceStart(m) < localDayKey(card.createdAt)
        ? "settle"
        : "credit";
    const paymentExcess = (p: PaymentRow) =>
      (p.excess as PaymentExcess | null) ?? excessOf(monthKeyOf(p));
    const paidUntil = (until: string) =>
      sumCents(
        payments
          .filter((p) => monthKeyOf(p) <= until)
          .map((p) => toCents(p.amount)),
      );
    const { pending, allocations } = allocatePayments(
      [
        { month: null, cents: opening },
        ...[...new Set(ledger.map((c) => c.month))].map((m) => ({
          month: m,
          cents: sumCents(
            ledger.filter((c) => c.month === m).map((c) => c.cents),
          ),
        })),
      ],
      payments.map((p) => ({
        id: p.id,
        month: monthKeyOf(p),
        excess: paymentExcess(p),
        cents: toCents(p.amount),
        paidAt: p.paidAt,
        createdAt: p.createdAt,
      })),
    );

    const unlistedOf = (p: PaymentRow) => allocations.get(p.id)?.unlisted ?? 0;
    const unlistedUntil = (until: string) =>
      sumCents(
        payments.filter((p) => monthKeyOf(p) <= until).map(unlistedOf),
      );
    const chargedUntil = (until: string) =>
      opening +
      unlistedUntil(until) +
      sumCents(ledger.filter((c) => c.month <= until).map((c) => c.cents));
    const creditAfter = (until: string) =>
      Math.max(0, paidUntil(until) - chargedUntil(until));

    const paidOnLimit = sumCents(
      payments
        .filter(
          (p) =>
            monthKeyOf(p) <= limitMonth ||
            cycleMonthOf(p.paidAt, cycleStartDay) <= limitMonth,
        )
        .map((p) => toCents(p.amount) - unlistedOf(p)),
    );
    const balance =
      opening +
      sumCents(
        ledger
          .filter((c) => c.usesLimit && c.limitMonth <= limitMonth)
          .map((c) => c.cents),
      ) -
      paidOnLimit;
    const usedLimit = Math.max(0, balance);

    const creditPayments = payments.flatMap((p) => {
      const paidMonth = monthKeyOf(p);
      const allocation = allocations.get(p.id);
      const credit =
        (allocation?.credit ?? 0) +
        sumCents(
          (allocation?.applied ?? [])
            .filter((a) => a.month !== null && a.month > paidMonth)
            .map((a) => a.cents),
        );
      if (credit === 0) return [];
      return {
        id: p.id,
        billingMonth: paidMonth,
        paidAt: p.paidAt.toISOString(),
        amount: Number(p.amount),
        credit: fromCents(credit),
      };
    });

    const monthExpenses = expenses.filter((e) => expenseMonth(e) === month);
    const monthDebts = activeDebts.filter((d) => debtMonth(d) === month);
    const monthSubscriptions = recurring.filter(
      (c) => c.invoiceMonth === month,
    );
    const monthSupplies = supplies.filter((s) => invoiceMonth(s) === month);
    const nextSupplies = supplies.filter(
      (s) => s.billingMonth <= month && invoiceMonth(s) > month,
    );
    const monthPayments = payments.filter((p) => monthKeyOf(p) === month);

    const unlisted = sumCents(monthPayments.map(unlistedOf));
    const listed = sumCents(
      [
        ...monthExpenses.map((e) => e.amount),
        ...monthDebts.map((d) => d.amount),
        ...monthSubscriptions.map((c) => c.amount),
        ...monthSupplies.map(spentAmount),
      ].map(toCents),
    );
    const monthlyInvoice = listed + unlisted;
    const monthlyPaid = sumCents(monthPayments.map((p) => toCents(p.amount)));
    const monthlyBorrowed = sumCents(
      monthPayments
        .filter((p) => p.source === "borrowed")
        .map((p) => toCents(p.amount)),
    );
    const openIn = (matches: (invoiceMonth: string | null) => boolean) =>
      sumCents(pending.filter((i) => matches(i.month)).map((i) => i.cents));
    const monthlyRemaining =
      month < startMonth
        ? Math.min(
            listed,
            openIn((m) => m === null),
          )
        : openIn((m) => m === month);
    const previousRemaining =
      month < startMonth ? 0 : openIn((m) => m === null || m < month);

    const creditCarriedIn = creditAfter(shiftMonth(month, -1));
    const previousMonth = shiftMonth(month, -1);
    const previousBalance = Math.max(
      0,
      chargedUntil(previousMonth) - paidUntil(previousMonth),
    );
    const countedInInvoice = chargedUntil(month) - chargedUntil(previousMonth);
    const cycle = invoiceCycleOf(month, card, cycleStartDay);

    return {
      id: card.id,
      memberId: card.memberId,
      bank: card.bank,
      limit: fromCents(limit),
      initialUsedLimit: fromCents(opening),
      closingDay: card.closingDay,
      dueDay: card.dueDay,
      createdAt: card.createdAt.toISOString(),
      updatedAt: card.updatedAt.toISOString(),
      isArchived: card.isArchived,
      archivedAt: card.archivedAt?.toISOString() ?? null,
      hasHistory:
        expenses.length +
          debts.length +
          subscriptions.length +
          supplies.length +
          payments.length >
        0,
      billingMonth: month,
      dueDate: cycle.dueDate.toISOString(),
      cycleStart: cycle.cycleStart.toISOString(),
      cycleEnd: cycle.cycleEnd.toISOString(),
      status: invoiceStatus({
        total: monthlyInvoice,
        remaining: monthlyRemaining,
        creditIn: creditCarriedIn,
        cycleEnd: dayKey(cycle.cycleEnd),
        dueDate: dayKey(cycle.dueDate),
        today,
      }),
      usedLimit: fromCents(usedLimit),
      availableLimit: fromCents(Math.max(0, limit - usedLimit)),
      overLimit: fromCents(Math.max(0, usedLimit - limit)),
      creditAvailable: fromCents(Math.max(0, -balance)),
      creditCarriedIn: fromCents(creditCarriedIn),
      creditCarriedOut: fromCents(creditAfter(month)),
      previousRemaining: fromCents(previousRemaining),
      previousBalance: fromCents(previousBalance),
      coveredByInitialLimit: fromCents(monthlyInvoice - countedInInvoice),
      monthlyInvoice: fromCents(monthlyInvoice),
      unlistedAmount: fromCents(unlisted),
      excessDefault: excessOf(month),
      creditPayments,
      monthlyPaid: fromCents(monthlyPaid),
      monthlyPaidBorrowed: fromCents(monthlyBorrowed),
      monthlyRemaining: fromCents(monthlyRemaining),
      monthlyCommitment: fromCents(monthlyPaid + monthlyRemaining),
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
        subscriptions: monthSubscriptions.map(({ subscription: s, ...c }) => ({
          id: s.id,
          title: s.title,
          amount: c.amount,
          type: s.type,
          billingDay: s.billingDay,
          startMonth: s.startMonth,
          endMonth: s.endMonth,
          billingMonth: c.billingMonth,
          chargeDate: `${c.day}T12:00:00.000Z`,
          automatic: c.automatic,
          markedPaid: c.markedPaid,
        })),
        supplies: monthSupplies.map(serializeSupply),
      },
      linkedIds: {
        expenses: expenses
          .filter((e) => e.billingMonth === month || expenseMonth(e) === month)
          .map((e) => e.id),
        debts: activeDebts
          .filter((d) => d.targetMonth === month || debtMonth(d) === month)
          .map((d) => d.id),
        subscriptions: subscriptions
          .filter((s) => {
            const record = s.charges.find((c) => c.billingMonth === month);
            return record
              ? record.creditCardId === card.id
              : s.creditCardId === card.id && isActiveIn(s, month);
          })
          .map((s) => s.id),
      },
      nextInvoiceSupplies: nextSupplies.map(serializeSupply),
      payments: monthPayments.map((p) => {
        const allocation = allocations.get(p.id);
        return {
          ...serializePayment(p),
          allocations: (allocation?.applied ?? []).map((a) => ({
            billingMonth: a.month,
            amount: fromCents(a.cents),
          })),
          credit: fromCents(allocation?.credit ?? 0),
          unlisted: fromCents(allocation?.unlisted ?? 0),
        };
      }),
    };
  }

  async list(
    houseId: string,
    memberId: string,
    month: string | undefined,
    onlyAvailable = false,
    archived = false,
  ) {
    const cards = (await this.load(houseId, memberId, month)).filter(
      (c) => c.isArchived === archived,
    );
    return onlyAvailable ? cards.filter((c) => c.availableLimit > 0) : cards;
  }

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
      true,
    );
    return byMonth.get(month)?.[0]?.availableLimit ?? 0;
  }

  async snapshots(
    houseId: string,
    ownerId: string,
    id: string,
    months: string[],
  ) {
    const byMonth = await this.loadMany(
      houseId,
      ownerId,
      months,
      id,
      [],
      true,
    );
    return new Map(months.map((m) => [m, byMonth.get(m)?.[0]]));
  }

  async getById(houseId: string, memberId: string, id: string, month: string | undefined) {
    const [card] = await this.load(houseId, memberId, month, id);
    return card;
  }

  async summary(houseId: string, memberId: string, month?: string) {
    const target = month ?? (await this.monthOf(memberId));
    const cards = await this.load(houseId, memberId, target);
    return this.summarize(cards, target);
  }

  async summaries(houseId: string, memberId: string, months: string[]) {
    const byMonth = await this.loadMany(houseId, memberId, months);
    return new Map(
      months.map((m) => [m, this.summarize(byMonth.get(m) ?? [], m)]),
    );
  }

  private summarize(
    cards: CardInvoice[],
    month: string,
  ) {
    const active = cards.filter((c) => !c.isArchived);
    return {
      billingMonth: month,
      totalCreditLimit: sum(active.map((c) => c.limit)),
      totalCreditUsed: sum(active.map((c) => c.usedLimit)),
      totalCreditAvailable: sum(active.map((c) => c.availableLimit)),
      totalMonthlyInvoice: sum(cards.map((c) => c.monthlyInvoice)),
      totalMonthlyPaid: sum(cards.map((c) => c.monthlyPaid)),
      totalMonthlyPaidBorrowed: sum(cards.map((c) => c.monthlyPaidBorrowed)),
      totalMonthlyRemaining: sum(cards.map((c) => c.monthlyRemaining)),
      totalMonthlyCommitment: sum(cards.map((c) => c.monthlyCommitment)),
      cardsSummary: cards.map((c) => ({
        id: c.id,
        bank: c.bank,
        isArchived: c.isArchived,
        dueDay: c.dueDay,
        dueDate: c.dueDate,
        cycleStart: c.cycleStart,
        cycleEnd: c.cycleEnd,
        status: c.status,
        limit: c.limit,
        usedLimit: c.usedLimit,
        availableLimit: c.availableLimit,
        overLimit: c.overLimit,
        creditAvailable: c.creditAvailable,
        creditCarriedIn: c.creditCarriedIn,
        creditCarriedOut: c.creditCarriedOut,
        previousRemaining: c.previousRemaining,
        excessDefault: c.excessDefault,
        openInvoice: c.openInvoice,
        monthlyInvoice: c.monthlyInvoice,
        monthlyPaid: c.monthlyPaid,
        monthlyPaidBorrowed: c.monthlyPaidBorrowed,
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
          status: c.status,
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
              automatic: s.automatic,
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
        expenses: cards.flatMap((c) => c.linkedIds.expenses),
        debts: cards.flatMap((c) => c.linkedIds.debts),
        subscriptions: cards.flatMap((c) => c.linkedIds.subscriptions),
        supplies: cards.flatMap((c) => c.items.supplies.map((s) => s.id)),
      },
    };
  }

  async create(
    houseId: string,
    memberId: string,
    data: CreateCreditCardInput,
    month: string | undefined,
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
    month: string | undefined,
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
    await inTransaction(async (tx) => {
      await assertCreditCardOwner(houseId, memberId, id, tx);
      await tx.$queryRaw`SELECT "id" FROM "CreditCard" WHERE "id" = ${id} FOR UPDATE`;
      const where = { where: { creditCardId: id } };
      const history = await Promise.all([
        tx.expense.count(where),
        tx.debt.count(where),
        tx.subscription.count(where),
        tx.subscriptionCharge.count(where),
        tx.supplyChecklist.count(where),
        tx.creditCardPayment.count(where),
      ]);
      if (history.some((count) => count > 0)) {
        throw new HttpError(
          409,
          "Este cartão tem histórico e não pode ser excluído. Arquive o cartão para manter as faturas.",
        );
      }
      await tx.creditCard.delete({ where: { id } });
    });
    return { message: "Cartão de crédito excluído com sucesso." };
  }

  async setArchived(
    houseId: string,
    memberId: string,
    id: string,
    isArchived: boolean,
    month: string | undefined,
  ) {
    await inTransaction(async (tx) => {
      await assertCreditCardOwner(houseId, memberId, id, tx);
      await lockCards(tx, houseId, [id]);
      if (isArchived) {
        const thisMonth = await new CreditCardService(tx).monthOf(memberId);
        const subscriptions = await tx.subscription.count({
          where: {
            creditCardId: id,
            OR: [{ endMonth: null }, { endMonth: { gte: thisMonth } }],
          },
        });
        if (subscriptions > 0) {
          throw new HttpError(
            409,
            "Troque o cartão das assinaturas ativas antes de arquivar.",
          );
        }
      }
      await tx.creditCard.updateMany({
        where: { id, isArchived: !isArchived },
        data: { isArchived, archivedAt: isArchived ? new Date() : null },
      });
    });
    return this.getById(houseId, memberId, id, month);
  }

  async addPayment(
    houseId: string,
    memberId: string,
    id: string,
    data: CreateCreditCardPaymentInput,
  ) {
    const { payment, repeated } = await inTransaction(async (tx) => {
      await assertCreditCardOwner(houseId, memberId, id, tx);
      await lockCards(tx, houseId, [id]);
      const known = data.idempotencyKey
        ? await tx.creditCardPayment.findUnique({
            where: {
              creditCardId_idempotencyKey: {
                creditCardId: id,
                idempotencyKey: data.idempotencyKey,
              },
            },
            include: paymentInclude,
          })
        : null;
      if (known) {
        const sameRequest =
          toCents(known.amount) === toCents(data.amount) &&
          known.month === data.month &&
          known.year === data.year &&
          known.source === data.source &&
          known.excess === (data.excess ?? null);
        if (!sameRequest) {
          throw new HttpError(
            409,
            "Este envio já foi usado em outro pagamento. Abra o formulário de novo.",
          );
        }
        return { payment: known, repeated: true };
      }

      const linkedDebtId =
        data.source === "borrowed" && data.loan
          ? await this.createLoan(tx, houseId, memberId, data.amount, data.loan)
          : null;
      const created = await tx.creditCardPayment.create({
        data: {
          creditCardId: id,
          houseId,
          memberId,
          amount: data.amount,
          month: data.month,
          year: data.year,
          ...(data.paidAt ? { paidAt: new Date(data.paidAt) } : {}),
          note: data.note || null,
          source: data.source,
          excess: data.excess ?? null,
          linkedDebtId,
          idempotencyKey: data.idempotencyKey ?? null,
        },
        include: paymentInclude,
      });
      return { payment: created, repeated: false };
    });
    const card = await this.getById(
      houseId,
      memberId,
      id,
      toMonthKey(data.year, data.month),
    );
    return { payment: serializePayment(payment), card, repeated };
  }

  private async createLoan(
    tx: Transaction,
    houseId: string,
    memberId: string,
    amount: number,
    loan: NonNullable<CreateCreditCardPaymentInput["loan"]>,
  ) {
    const member = await tx.member.findUnique({
      where: { id: memberId },
      select: { cycleStartDay: true },
    });
    const debt = await tx.debt.create({
      data: {
        houseId,
        debtorMemberId: memberId,
        title: loan.description || `Empréstimo de ${loan.creditorName}`,
        amount,
        type: "individual",
        status: "open",
        targetMonth: cycleMonthOfDay(loan.dueDate, member?.cycleStartDay),
        dueDate: noonOfDay(loan.dueDate),
        creditorName: loan.creditorName,
        creditorPixKey: loan.creditorPixKey || null,
      },
      select: { id: true },
    });
    return debt.id;
  }

  async updatePayment(
    houseId: string,
    memberId: string,
    id: string,
    paymentId: string,
    excess: PaymentExcess,
  ) {
    const payment = await inTransaction(async (tx) => {
      await assertCreditCardOwner(houseId, memberId, id, tx);
      await lockCards(tx, houseId, [id]);
      const found = await tx.creditCardPayment.findFirst({
        where: { id: paymentId, creditCardId: id, houseId },
        select: { id: true },
      });
      if (!found) throw new HttpError(404, "Pagamento não encontrado.");
      return tx.creditCardPayment.update({
        where: { id: paymentId },
        data: { excess },
      });
    });
    return this.getById(houseId, memberId, id, monthKeyOf(payment));
  }

  async deletePayment(
    houseId: string,
    memberId: string,
    id: string,
    paymentId: string,
  ) {
    const { payment, message } = await inTransaction(async (tx) => {
      await assertCreditCardOwner(houseId, memberId, id, tx);
      await lockCards(tx, houseId, [id]);
      const found = await tx.creditCardPayment.findFirst({
        where: { id: paymentId, creditCardId: id, houseId },
        include: paymentInclude,
      });
      if (!found) throw new HttpError(404, "Pagamento não encontrado.");
      await tx.creditCardPayment.delete({ where: { id: paymentId } });
      if (!found.linkedDebt) {
        return { payment: found, message: "Pagamento estornado com sucesso." };
      }
      const removed = await tx.debt.deleteMany({
        where: {
          id: found.linkedDebt.id,
          status: { in: ["open", "postponed"] },
        },
      });
      return {
        payment: found,
        message: removed.count
          ? "Pagamento estornado e dívida do empréstimo excluída."
          : "Pagamento estornado. A dívida do empréstimo já tinha sido movimentada e foi mantida.",
      };
    });
    const card = await this.getById(houseId, memberId, id, monthKeyOf(payment));
    return { message, card };
  }

  async statement(
    houseId: string,
    memberId: string,
    id: string,
    month: string,
  ) {
    return invoiceStatement(await this.getById(houseId, memberId, id, month));
  }
}

type InvoiceDetails = ReturnType<CreditCardService["compute"]>;

export type CardInvoice = InvoiceDetails & {
  openInvoice: ReturnType<typeof openInvoiceOf>;
};
