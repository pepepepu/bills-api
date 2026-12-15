/** Soma (ou subtrai) meses de "2026-11". */
export const shiftMonth = (month: string, delta: number) => {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

/** Mesmo dia, `delta` meses depois. Se o mês não tiver o dia (31), usa o último. */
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

/**
 * Vencimento de uma cobrança do dia `day` dentro da janela de pagamentos do
 * mês. Com a janela começando no dia `startDay` (ex.: 25), o mês "2026-12"
 * vai de 25/11 a 24/12: uma cobrança do dia 25 cai em 25/11.
 */
export const dateInCycle = (month: string, day: number, startDay = 1) =>
  startDay > 1 && day >= startDay
    ? dateInMonth(shiftMonth(month, -1), day)
    : dateInMonth(month, day);

/** Data (meio-dia UTC) do dia `day` em "2026-11", limitada ao fim do mês. */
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

export const countMonths = (from: string, to: string) => {
  if (from > to) return 0;
  const [fy, fm] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  return (ty - fy) * 12 + (tm - fm) + 1;
};

/** Filtro do Prisma para um mês ("2026-11") ou vários (`in`). */
export const monthFilter = (month: string | string[]) =>
  Array.isArray(month) ? { in: month } : month;
