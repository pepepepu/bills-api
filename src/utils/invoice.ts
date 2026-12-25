export const toCents = (value: unknown) => Math.round(Number(value) * 100);

export const fromCents = (cents: number) => cents / 100;

export const sumCents = (values: number[]) =>
  values.reduce((total, value) => total + value, 0);

export type InvoiceStatus = "open" | "closed" | "paid" | "overdue" | "covered";

type InvoiceTotal = { month: string | null; cents: number };

type InvoicePayment = {
  id: string;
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
  const pending = invoices.map((invoice) => ({ ...invoice })).sort(byInvoiceMonth);
  const allocations = new Map<string, { applied: Allocation[]; credit: number }>();

  for (const payment of [...payments].sort(byPaymentDate)) {
    const applied: Allocation[] = [];
    let left = payment.cents;
    for (const invoice of pending) {
      if (left === 0) break;
      const cents = Math.min(left, invoice.cents);
      if (cents === 0) continue;
      invoice.cents -= cents;
      left -= cents;
      applied.push({ month: invoice.month, cents });
    }
    allocations.set(payment.id, { applied, credit: left });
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
