import {
  type CardDays,
  cycleMonthOf,
  cycleMonthOfDay,
  dateInCycle,
  dayKey,
  invoiceMonthOfDay,
  localDayKey,
  shiftMonth,
} from "./month.js";

export const toCents = (value: unknown) => Math.round(Number(value) * 100);

export const fromCents = (cents: number) => cents / 100;

export const sumCents = (values: number[]) =>
  values.reduce((total, value) => total + value, 0);

export type InvoiceStatus = "open" | "closed" | "paid" | "overdue" | "covered";

type InvoiceTotal = { month: string | null; cents: number };

export type PaymentExcess = "credit" | "settle";

type InvoicePayment = {
  id: string;
  month: string;
  excess: PaymentExcess;
  cents: number;
  paidAt: Date;
  createdAt: Date;
};

type Allocation = { month: string | null; cents: number };

const byInvoiceMonth = (a: InvoiceTotal, b: InvoiceTotal) =>
  (a.month ?? "").localeCompare(b.month ?? "");

const byPaymentDate = (a: InvoicePayment, b: InvoicePayment) =>
  a.paidAt.getTime() - b.paidAt.getTime() ||
  a.createdAt.getTime() - b.createdAt.getTime() ||
  a.id.localeCompare(b.id);

export function allocatePayments(
  invoices: InvoiceTotal[],
  payments: InvoicePayment[],
) {
  const pending = invoices
    .map((invoice) => ({ ...invoice }))
    .sort(byInvoiceMonth);
  const allocations = new Map<
    string,
    { applied: Allocation[]; credit: number; unlisted: number }
  >();

  for (const payment of [...payments].sort(byPaymentDate)) {
    const applied: Allocation[] = [];
    let left = payment.cents;
    const settles = payment.excess === "settle";
    for (const invoice of pending) {
      if (left === 0) break;
      if (settles && invoice.month && invoice.month > payment.month) break;
      const cents = Math.min(left, invoice.cents);
      if (cents === 0) continue;
      invoice.cents -= cents;
      left -= cents;
      applied.push({ month: invoice.month, cents });
    }
    const unlisted = settles ? left : 0;
    if (unlisted > 0) applied.push({ month: payment.month, cents: unlisted });
    allocations.set(payment.id, {
      applied,
      credit: left - unlisted,
      unlisted,
    });
  }

  return { pending, allocations };
}

export function invoiceStatus(invoice: {
  total: number;
  remaining: number;
  creditIn: number;
  cycleEnd: string;
  dueDate: string;
  today: string;
}): InvoiceStatus {
  const { total, remaining, creditIn, cycleEnd, dueDate, today } = invoice;
  const closed = today > cycleEnd;
  if (remaining > 0) {
    if (today > dueDate) return "overdue";
    return closed ? "closed" : "open";
  }
  if (total === 0) return closed ? "paid" : "open";
  return !closed || creditIn >= total ? "covered" : "paid";
}

export function distributeCents(total: number, weights: number[]) {
  if (weights.length === 0) return [];
  const sum = sumCents(weights);
  const bases = sum > 0 ? weights : weights.map(() => 1);
  const divisor = sum > 0 ? sum : weights.length;
  const exact = bases.map((weight) => BigInt(total) * BigInt(weight));
  const shares = exact.map((value) => Number(value / BigInt(divisor)));
  const missing = total - sumCents(shares);
  const byRemainder = exact
    .map((value, index) => ({ index, rest: value % BigInt(divisor) }))
    .sort((a, b) =>
      a.rest === b.rest ? a.index - b.index : a.rest > b.rest ? -1 : 1,
    );
  for (const { index } of byRemainder.slice(0, missing)) shares[index] += 1;
  return shares;
}

type RecurringCharge = {
  amount: unknown;
  creditCardId: string | null;
  billingDay: number;
  startMonth: string;
  endMonth: string | null;
  createdAt: Date;
  cardLinkedAt: Date | null;
  payments: { billingMonth: string }[];
  charges: {
    billingMonth: string;
    amount: unknown;
    chargedOn: Date;
    creditCardId: string | null;
    automatic: boolean;
  }[];
};

export function subscriptionCharges(
  subscription: RecurringCharge,
  card: CardDays & { id: string; createdAt: Date },
  month: string,
  startDay: number,
  today: string,
) {
  const marked = new Set(subscription.payments.map((p) => p.billingMonth));
  const recorded = new Map(
    subscription.charges.map((c) => [c.billingMonth, c]),
  );
  const linked = subscription.creditCardId === card.id;
  const firstAutomatic = cycleMonthOf(
    subscription.cardLinkedAt ?? subscription.createdAt,
    startDay,
  );
  const cardSince = localDayKey(card.createdAt);
  const projected = month > cycleMonthOfDay(today, startDay);
  const last =
    subscription.endMonth && subscription.endMonth < month
      ? subscription.endMonth
      : month;

  const months = new Set(
    subscription.charges
      .filter((c) => c.creditCardId === card.id && c.billingMonth <= month)
      .map((c) => c.billingMonth),
  );
  if (linked) {
    for (let m = subscription.startMonth; m <= last; m = shiftMonth(m, 1)) {
      months.add(m);
    }
  }

  const charges = [];
  for (const m of [...months].sort()) {
    const record = recorded.get(m);
    if (record && record.creditCardId !== card.id) continue;
    const day = dayKey(
      record?.chargedOn ?? dateInCycle(m, subscription.billingDay, startDay),
    );
    if (day < cardSince) continue;
    const automatic =
      record?.automatic ||
      (linked && m >= firstAutomatic && (projected || day <= today));
    if (!automatic && !marked.has(m)) continue;
    charges.push({
      billingMonth: m,
      invoiceMonth: invoiceMonthOfDay(day, card, startDay),
      day,
      amount: Number(record?.amount ?? subscription.amount),
      automatic,
      markedPaid: marked.has(m),
      charged: day <= today || marked.has(m),
    });
  }
  return charges;
}
