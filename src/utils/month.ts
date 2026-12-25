export const shiftMonth = (month: string, delta: number) => {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

export const shiftDate = (date: Date, delta: number) => {
  const day = date.getUTCDate();
  const d = new Date(date);
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + delta);
  const last = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
  ).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d;
};

export const dateInCycle = (month: string, day: number, startDay = 1) =>
  startDay > 1 && day >= startDay
    ? dateInMonth(shiftMonth(month, -1), day)
    : dateInMonth(month, day);

export const dayKey = (date: Date) => date.toISOString().slice(0, 10);

export const localDayKey = (date: Date) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);

export const isPastDue = (dueDate: Date, now = new Date()) =>
  dayKey(dueDate) < localDayKey(now);

export const cycleMonthOfDay = (day: string, startDay = 1) => {
  const month = day.slice(0, 7);
  return startDay > 1 && day >= dayKey(dateInMonth(month, startDay))
    ? shiftMonth(month, 1)
    : month;
};

export const cycleMonthOf = (date: Date, startDay = 1) =>
  cycleMonthOfDay(localDayKey(date), startDay);

export type CardDays = { closingDay: number; dueDay: number };

const dueMonthOffset = (card: CardDays) =>
  card.closingDay < card.dueDay ? 0 : 1;

export const invoiceMonthOfDay = (
  day: string,
  card: CardDays,
  startDay = 1,
) => {
  const month = day.slice(0, 7);
  const closing = dayKey(dateInMonth(month, card.closingDay));
  const closingMonth = day <= closing ? month : shiftMonth(month, 1);
  const dueMonth = shiftMonth(closingMonth, dueMonthOffset(card));
  return startDay > 1 && card.dueDay >= startDay
    ? shiftMonth(dueMonth, 1)
    : dueMonth;
};

export const invoiceCycleOf = (month: string, card: CardDays, startDay = 1) => {
  const dueDate = dateInCycle(month, card.dueDay, startDay);
  const closingMonth = shiftMonth(monthOfDate(dueDate), -dueMonthOffset(card));
  const cycleEnd = dateInMonth(closingMonth, card.closingDay);
  const cycleStart = dateInMonth(shiftMonth(closingMonth, -1), card.closingDay);
  cycleStart.setUTCDate(cycleStart.getUTCDate() + 1);
  return { cycleStart, cycleEnd, dueDate };
};

export const invoiceMonthOf = (
  month: string,
  day: string | null,
  card: CardDays,
  startDay = 1,
) => {
  if (!day) return month;
  const inCycle =
    day >= dayKey(dateInCycle(month, startDay, startDay)) &&
    day < dayKey(dateInCycle(shiftMonth(month, 1), startDay, startDay));
  return inCycle ? invoiceMonthOfDay(day, card, startDay) : month;
};

export const dateInMonth = (month: string, day: number) => {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1, Math.min(day, last), 12));
};

export const currentMonth = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
  })
    .format(new Date())
    .slice(0, 7);

export const toMonthKey = (year: number, month: number) =>
  `${year}-${String(month).padStart(2, "0")}`;

export const monthOfDate = (date: Date) =>
  toMonthKey(date.getUTCFullYear(), date.getUTCMonth() + 1);

export const monthFilter = (month: string | string[]) =>
  Array.isArray(month) ? { in: month } : month;
