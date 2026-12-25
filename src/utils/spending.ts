import type { SpendingCategory } from "../schemas/spending.schema.js";
import type { SupplyCategory } from "../schemas/supply.schema.js";
import { dayKey, localDayKey } from "./month.js";

export const plainText = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();

const CATEGORY_FROM_SUPPLY: Record<string, SpendingCategory> = {
  mercado: "Mercado",
  feira: "Mercado",
  acougue: "Mercado",
  padaria: "Mercado",
  bebidas: "Mercado",
  farmacia: "Saúde",
  casa: "Casa",
  limpeza: "Casa",
  higiene: "Pessoal",
  pets: "Pets",
};

const CATEGORY_TO_SUPPLY: Record<SpendingCategory, SupplyCategory> = {
  Mercado: "Mercado",
  Alimentação: "Outros",
  Lazer: "Outros",
  Transporte: "Outros",
  Saúde: "Farmácia",
  Casa: "Casa",
  Pessoal: "Higiene",
  Pets: "Pets",
  Outros: "Outros",
};

export const spendingCategoryOf = (category: string): SpendingCategory =>
  CATEGORY_FROM_SUPPLY[plainText(category)] ?? "Outros";

export const supplyCategoryOf = (category: SpendingCategory) =>
  CATEGORY_TO_SUPPLY[category];

export const supplyCost = (s: { actualCost: unknown; estimatedCost: unknown }) =>
  Number(s.actualCost) || Number(s.estimatedCost);

export const spentAmount = (s: {
  amount: unknown;
  actualCost: unknown;
  estimatedCost: unknown;
}) => (s.amount === null ? supplyCost(s) : Number(s.amount));

export const spentDay = (s: {
  spentAt: Date | null;
  purchasedAt: Date | null;
}) => {
  if (s.spentAt) return dayKey(s.spentAt);
  return s.purchasedAt ? localDayKey(s.purchasedAt) : null;
};

export const dateOfDay = (day: string) => new Date(`${day}T00:00:00.000Z`);

export const noonOfDay = (day: string) => new Date(`${day}T12:00:00.000Z`);

export const visibleTo = (memberId: string) => ({
  OR: [{ isShared: true }, { ownerMemberId: memberId }],
});
