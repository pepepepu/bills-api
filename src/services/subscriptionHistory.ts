import type { Transaction } from "../lib/transaction.js";
import { subscriptionCharges } from "../utils/invoice.js";
import {
  cycleMonthOfDay,
  dateInCycle,
  dayKey,
  invoiceCycleOf,
  localDayKey,
  shiftMonth,
} from "../utils/month.js";
import { dateOfDay } from "../utils/spending.js";

const historyInclude = {
  payments: { select: { billingMonth: true } },
  charges: true,
  ownerMember: { select: { cycleStartDay: true } },
  creditCard: { include: { member: { select: { cycleStartDay: true } } } },
} as const;

const loadHistory = (tx: Transaction, id: string) =>
  tx.subscription.findUniqueOrThrow({
    where: { id },
    include: historyInclude,
  });

type SubscriptionHistory = Awaited<ReturnType<typeof loadHistory>>;

type NextValues = {
  amount: number;
  billingDay: number;
  creditCardId: string | null;
};

const chargesOnCard = (subscription: SubscriptionHistory, month: string) => {
  const card = subscription.creditCard;
  if (!card) return [];
  const startDay = card.member.cycleStartDay;
  const today = localDayKey(new Date());
  return subscriptionCharges(subscription, card, month, startDay, today).map(
    (charge) => ({
      ...charge,
      closed:
        dayKey(invoiceCycleOf(charge.invoiceMonth, card, startDay).cycleEnd) <
        today,
      occurred: charge.day <= today,
    }),
  );
};

const startDayOf = (subscription: SubscriptionHistory) =>
  (subscription.creditCard?.member ?? subscription.ownerMember).cycleStartDay;

export async function keepSubscriptionHistory(
  tx: Transaction,
  id: string,
  next: NextValues,
) {
  const subscription = await loadHistory(tx, id);
  const startDay = startDayOf(subscription);
  const currentMonth = cycleMonthOfDay(localDayKey(new Date()), startDay);
  const changesCard = next.creditCardId !== subscription.creditCardId;
  const onCard = new Map(
    chargesOnCard(subscription, currentMonth).map((c) => [c.billingMonth, c]),
  );
  const recorded = new Map(
    subscription.charges.map((c) => [c.billingMonth, c]),
  );
  const last =
    subscription.endMonth && subscription.endMonth < currentMonth
      ? subscription.endMonth
      : currentMonth;

  const missing = [];
  for (let m = subscription.startMonth; m <= last; m = shiftMonth(m, 1)) {
    if (recorded.has(m)) continue;
    const charge = onCard.get(m);
    const keep = charge
      ? charge.closed || (changesCard && charge.occurred)
      : m < currentMonth;
    if (!keep) continue;
    missing.push({
      subscriptionId: id,
      billingMonth: m,
      amount: subscription.amount,
      chargedOn: dateOfDay(
        charge?.day ??
          dayKey(dateInCycle(m, subscription.billingDay, startDay)),
      ),
      creditCardId: charge ? subscription.creditCardId : null,
      automatic: charge?.automatic ?? false,
    });
  }
  if (missing.length > 0) {
    await tx.subscriptionCharge.createMany({
      data: missing,
      skipDuplicates: true,
    });
  }

  for (const record of subscription.charges) {
    const month = record.billingMonth;
    const charge = onCard.get(month);
    const stays = charge
      ? charge.closed || (changesCard && charge.occurred)
      : month < currentMonth ||
        (record.creditCardId !== null &&
          record.creditCardId !== subscription.creditCardId);
    if (stays) {
      if (charge?.automatic && !record.automatic) {
        await tx.subscriptionCharge.update({
          where: { id: record.id },
          data: { automatic: true },
        });
      }
      continue;
    }
    await tx.subscriptionCharge.update({
      where: { id: record.id },
      data: {
        amount: next.amount,
        chargedOn: dateInCycle(month, next.billingDay, startDay),
        ...(record.creditCardId === null
          ? {}
          : { creditCardId: next.creditCardId }),
      },
    });
  }
}

export async function recordSubscriptionPayment(
  tx: Transaction,
  id: string,
  month: string,
) {
  const subscription = await loadHistory(tx, id);
  const record = subscription.charges.find((c) => c.billingMonth === month);
  const startDay = startDayOf(subscription);
  const currentMonth = cycleMonthOfDay(localDayKey(new Date()), startDay);
  if (record && (record.automatic || month < currentMonth)) return;
  const values = {
    amount: subscription.amount,
    chargedOn: dateInCycle(month, subscription.billingDay, startDay),
    creditCardId: subscription.creditCardId,
  };
  await tx.subscriptionCharge.upsert({
    where: {
      subscriptionId_billingMonth: { subscriptionId: id, billingMonth: month },
    },
    create: { subscriptionId: id, billingMonth: month, ...values },
    update: values,
  });
}

export async function forgetSubscriptionPayment(
  tx: Transaction,
  id: string,
  month: string,
) {
  const subscription = await loadHistory(tx, id);
  const currentMonth = cycleMonthOfDay(
    localDayKey(new Date()),
    startDayOf(subscription),
  );
  const record = subscription.charges.find((c) => c.billingMonth === month);
  if (!record || record.automatic || month < currentMonth) return;
  await tx.subscriptionCharge.delete({ where: { id: record.id } });
}
