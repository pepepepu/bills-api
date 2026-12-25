import { dayKey } from "./month.js";

export const spentAmount = (s: { amount: unknown }) => Number(s.amount);

export const spentDay = (s: { spentAt: Date | null }) =>
  s.spentAt && dayKey(s.spentAt);

export const dateOfDay = (day: string) => new Date(`${day}T00:00:00.000Z`);

export const noonOfDay = (day: string) => new Date(`${day}T12:00:00.000Z`);

export const visibleTo = (memberId: string) => ({
  OR: [{ isShared: true }, { ownerMemberId: memberId }],
});
