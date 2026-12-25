import { sumCents, toCents } from "../utils/invoice.js";
import type { CardInvoice } from "./CreditCardService.js";

type TermKey =
  | "previousBalance"
  | "charges"
  | "coveredByInitialLimit"
  | "creditCarriedIn"
  | "payments"
  | "laterPayments";

const formatCents = (cents: number) =>
  new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2 }).format(
    cents / 100,
  );

function equationOf(
  credits: { key: TermKey; cents: number }[],
  debits: { key: TermKey; cents: number }[],
  resultCents: number,
  isCredit: boolean,
) {
  const signed = (terms: typeof credits, sign: 1 | -1) =>
    terms.filter((t) => t.cents > 0).map((t) => ({ ...t, sign }));
  const terms = isCredit
    ? [...signed(credits, 1), ...signed(debits, -1)]
    : [...signed(debits, 1), ...signed(credits, -1)];
  const left = terms
    .map((t, index) => {
      const value = formatCents(t.cents);
      if (index === 0) return t.sign === 1 ? value : `− ${value}`;
      return `${t.sign === 1 ? "+" : "−"} ${value}`;
    })
    .join(" ");
  return {
    terms,
    text: `${left || formatCents(0)} = ${formatCents(resultCents)}`,
  };
}

const group = <T extends { amountCents: number }>(items: T[]) => ({
  totalCents: sumCents(items.map((i) => i.amountCents)),
  items,
});

export function invoiceStatement(invoice: CardInvoice) {
  const { items } = invoice;
  const charges = toCents(invoice.monthlyInvoice);
  const creditCarriedIn = toCents(invoice.creditCarriedIn);
  const creditCarriedOut = toCents(invoice.creditCarriedOut);
  const unlisted = toCents(invoice.unlistedAmount);
  const payments = toCents(invoice.monthlyPaid);
  const previousBalance = toCents(invoice.previousBalance);
  const coveredByInitialLimit = toCents(invoice.coveredByInitialLimit);
  const previousRemaining = toCents(invoice.previousRemaining);
  const remaining = toCents(invoice.monthlyRemaining);
  const openTotal = previousRemaining + remaining;
  const laterPayments = Math.max(
    0,
    previousBalance +
      charges -
      coveredByInitialLimit -
      creditCarriedIn -
      payments +
      creditCarriedOut -
      openTotal,
  );
  const hasCredit = creditCarriedOut > 0;
  const result = hasCredit ? creditCarriedOut : openTotal;

  const equation = equationOf(
    [
      { key: "creditCarriedIn", cents: creditCarriedIn },
      { key: "payments", cents: payments },
      { key: "laterPayments", cents: laterPayments },
      { key: "coveredByInitialLimit", cents: coveredByInitialLimit },
    ],
    [
      { key: "charges", cents: charges },
      { key: "previousBalance", cents: previousBalance },
    ],
    result,
    hasCredit,
  );

  return {
    creditCardId: invoice.id,
    bank: invoice.bank,
    isArchived: invoice.isArchived,
    billingMonth: invoice.billingMonth,
    period: {
      cycleStart: invoice.cycleStart.slice(0, 10),
      cycleEnd: invoice.cycleEnd.slice(0, 10),
    },
    dueDate: invoice.dueDate.slice(0, 10),
    status: invoice.status,
    limitCents: toCents(invoice.limit),
    availableLimitCents: toCents(invoice.availableLimit),
    groups: {
      spendings: group(
        items.supplies
          .map((s) => ({
            id: s.id,
            description: s.title,
            category: s.spendingCategory,
            spentAt: s.spentAt,
            amountCents: toCents(s.amount),
          }))
          .sort((a, b) => (a.spentAt ?? "").localeCompare(b.spentAt ?? "")),
      ),
      subscriptions: group(
        items.subscriptions
          .map((s) => ({
            id: s.id,
            description: s.title,
            chargeDate: s.chargeDate.slice(0, 10),
            billingMonth: s.billingMonth,
            automatic: s.automatic,
            amountCents: toCents(s.amount),
          }))
          .sort((a, b) => a.chargeDate.localeCompare(b.chargeDate)),
      ),
      expenses: group(
        items.expenses.map((e) => ({
          id: e.id,
          description: e.title,
          dueDate: e.dueDate?.slice(0, 10) ?? null,
          isShared: e.isShared,
          amountCents: toCents(e.amount),
        })),
      ),
      debts: group(
        items.debts.map((d) => ({
          id: d.id,
          description: d.title,
          dueDate: d.dueDate?.slice(0, 10) ?? null,
          installmentNumber: d.installmentNumber,
          installmentTotal: d.installmentTotal,
          amountCents: toCents(d.amount),
        })),
      ),
      payments: group(
        invoice.payments.map((p) => ({
          id: p.id,
          paidAt: p.paidAt,
          source: p.source,
          note: p.note,
          linkedDebt: p.linkedDebt,
          amountCents: toCents(p.amount),
        })),
      ),
    },
    summary: {
      totalCents: charges,
      unlistedCents: unlisted,
      previousBalanceCents: previousBalance,
      coveredByInitialLimitCents: coveredByInitialLimit,
      creditCarriedInCents: creditCarriedIn,
      paymentsCents: payments,
      laterPaymentsCents: laterPayments,
      remainingCents: remaining,
      previousRemainingCents: previousRemaining,
      creditCarriedOutCents: creditCarriedOut,
      result: {
        kind: hasCredit ? "credit" : openTotal > 0 ? "remaining" : "settled",
        cents: result,
      },
      equation: equation.text,
      terms: equation.terms,
    },
  };
}
