import type { Transaction } from "../lib/transaction.js";
import { fromCents, toCents } from "../utils/invoice.js";
import {
  cycleMonthOf,
  dayKey,
  invoiceMonthOf,
  localDayKey,
} from "../utils/month.js";
import { spentDay } from "../utils/spending.js";
import { CreditCardService, formatBRL } from "./CreditCardService.js";

type SpendingRow = {
  isPurchased: boolean;
  creditCardId: string | null;
  billingMonth: string;
  spentAt: Date | null;
  purchasedAt: Date | null;
};

type CardImpact = {
  creditCardId: string;
  ownerId: string;
  limitMonth: string;
  invoiceMonths: string[];
};

type Snapshot = NonNullable<
  Awaited<ReturnType<CreditCardService["snapshots"]>> extends Map<
    string,
    infer T
  >
    ? T
    : never
>;

type CardSnapshots = Map<string, Map<string, Snapshot | undefined>>;

const INVOICE_STATE = {
  INVOICE_CLOSED: "fechada",
  INVOICE_PAID: "paga",
  INVOICE_OVERDUE: "vencida",
} as const;

export type SpendingWarning = {
  code: "CARD_LIMIT_EXCEEDED" | keyof typeof INVOICE_STATE;
  message: string;
  creditCardId: string;
  details: Record<string, string | number> | null;
};

export async function cardImpacts(
  tx: Transaction,
  houseId: string,
  rows: SpendingRow[],
) {
  const impacts = new Map<string, CardImpact>();
  for (const row of rows) {
    if (!row.isPurchased || !row.creditCardId) continue;
    const card = await tx.creditCard.findFirst({
      where: { id: row.creditCardId, houseId },
      select: {
        id: true,
        memberId: true,
        closingDay: true,
        dueDay: true,
        member: { select: { cycleStartDay: true } },
      },
    });
    if (!card) continue;
    const startDay = card.member.cycleStartDay;
    const invoiceMonth = invoiceMonthOf(
      row.billingMonth,
      spentDay(row),
      card,
      startDay,
    );
    const impact = impacts.get(card.id) ?? {
      creditCardId: card.id,
      ownerId: card.memberId,
      limitMonth: cycleMonthOf(new Date(), startDay),
      invoiceMonths: [],
    };
    if (row.billingMonth > impact.limitMonth) {
      impact.limitMonth = row.billingMonth;
    }
    if (!impact.invoiceMonths.includes(invoiceMonth)) {
      impact.invoiceMonths.push(invoiceMonth);
    }
    impacts.set(card.id, impact);
  }
  return [...impacts.values()];
}

export async function cardSnapshots(
  tx: Transaction,
  houseId: string,
  impacts: CardImpact[],
) {
  const service = new CreditCardService(tx);
  const snapshots: CardSnapshots = new Map();
  for (const { creditCardId, ownerId, limitMonth, invoiceMonths } of impacts) {
    snapshots.set(
      creditCardId,
      await service.snapshots(houseId, ownerId, creditCardId, [
        ...new Set([limitMonth, ...invoiceMonths]),
      ]),
    );
  }
  return snapshots;
}

const closedInvoiceCode = (invoice: Snapshot) => {
  if (invoice.status === "overdue") return "INVOICE_OVERDUE";
  if (invoice.monthlyInvoice === 0 || invoice.status === "closed") {
    return "INVOICE_CLOSED";
  }
  return "INVOICE_PAID";
};

const shortDay = (iso: string) => {
  const [year, month, day] = iso.slice(0, 10).split("-");
  return `${day}/${month}/${year}`;
};

export function spendingWarnings(
  viewerId: string,
  impacts: CardImpact[],
  before: CardSnapshots,
  after: CardSnapshots,
) {
  const warnings: SpendingWarning[] = [];
  const today = localDayKey(new Date());

  for (const impact of impacts) {
    const { creditCardId } = impact;
    const isOwner = impact.ownerId === viewerId;
    const pick = (snapshots: CardSnapshots, month: string) =>
      snapshots.get(creditCardId)?.get(month);

    const limitBefore = pick(before, impact.limitMonth);
    const limitAfter = pick(after, impact.limitMonth);
    if (
      limitBefore &&
      limitAfter &&
      limitAfter.overLimit > limitBefore.overLimit
    ) {
      warnings.push({
        code: "CARD_LIMIT_EXCEEDED",
        message: isOwner
          ? `O cartão ficou ${formatBRL(limitAfter.overLimit)} acima do limite.`
          : "O cartão deste gasto ficou acima do limite.",
        creditCardId,
        details: isOwner
          ? {
              limit: limitAfter.limit,
              usedLimit: limitAfter.usedLimit,
              overLimit: limitAfter.overLimit,
            }
          : null,
      });
    }

    for (const month of [...impact.invoiceMonths].sort()) {
      const previous = pick(before, month);
      const current = pick(after, month);
      if (!previous || !current) continue;
      const difference =
        toCents(current.monthlyInvoice) - toCents(previous.monthlyInvoice);
      if (difference === 0) continue;
      if (today <= dayKey(new Date(previous.cycleEnd))) continue;

      const code = closedInvoiceCode(previous);
      warnings.push({
        code,
        message: isOwner
          ? `A fatura com vencimento em ${shortDay(previous.dueDate)} já estava ${INVOICE_STATE[code]} e foi recalculada.`
          : "A fatura deste cartão já estava fechada e foi recalculada.",
        creditCardId,
        details: isOwner
          ? {
              billingMonth: month,
              dueDate: previous.dueDate.slice(0, 10),
              previousStatus: previous.status,
              status: current.status,
              difference: fromCents(difference),
              previousTotal: previous.monthlyInvoice,
              total: current.monthlyInvoice,
              remaining: current.monthlyRemaining,
              previousCredit: previous.creditCarriedOut,
              credit: current.creditCarriedOut,
            }
          : null,
      });
    }
  }
  return warnings;
}
