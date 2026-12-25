import type { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import {
  type Database,
  type Transaction,
  inTransaction,
  lockCards,
  lockSupply,
} from "../lib/transaction.js";
import {
  ConvertSpendingInput,
  CreateSpendingInput,
  SpendingCategory,
  SpendingQuery,
  UpdateSpendingInput,
} from "../schemas/spending.schema.js";
import { HttpError } from "../utils/httpError.js";
import { cycleMonthOfDay } from "../utils/month.js";
import {
  dateOfDay,
  noonOfDay,
  spendingCategoryOf,
  spentAmount,
  spentDay,
  supplyCategoryOf,
  supplyCost,
  visibleTo,
} from "../utils/spending.js";
import { creditCardSummarySelect } from "./CreditCardService.js";
import {
  cardImpacts,
  cardSnapshots,
  spendingWarnings,
} from "./spendingWarnings.js";

const include = {
  creditCard: { select: creditCardSummarySelect },
  paidByMember: { select: { id: true, name: true } },
} as const;

type SpendingRow = Prisma.SupplyChecklistGetPayload<{
  include: typeof include;
}>;

type SpendingInput = Partial<ConvertSpendingInput>;

const serialize = (row: SpendingRow) => ({
  id: row.id,
  description: row.itemName,
  amount: row.isPurchased ? spentAmount(row) : null,
  suggestedAmount: row.isPurchased ? null : supplyCost(row) || null,
  spentAt: row.isPurchased ? spentDay(row) : null,
  spendingCategory: row.spendingCategory ?? spendingCategoryOf(row.category),
  isShared: row.isShared,
  isPurchased: row.isPurchased,
  paymentMethod: row.paymentMethod,
  creditCardId: row.creditCardId,
  creditCard: row.creditCard,
  paidByMemberId: row.paidByMemberId,
  paidByMember: row.paidByMember,
  needsDateReview: row.needsDateReview,
  billingMonth: row.billingMonth,
});

const scopeFilter = (scope: SpendingQuery["scope"], memberId: string) => {
  if (scope === "house") return { isShared: true };
  if (scope === "mine") return { isShared: false, ownerMemberId: memberId };
  return visibleTo(memberId);
};

async function resolveCard(
  db: Database,
  houseId: string,
  memberId: string,
  data: SpendingInput,
  isShared: boolean,
  current?: SpendingRow,
) {
  const paymentMethod = data.paymentMethod ?? current?.paymentMethod ?? "cash";
  if (paymentMethod !== "card") {
    if (data.creditCardId) {
      throw new HttpError(400, "Só gastos no cartão podem ter um cartão.");
    }
    return { paymentMethod, card: null };
  }

  const creditCardId =
    data.creditCardId === undefined ? current?.creditCardId : data.creditCardId;
  if (!creditCardId) throw new HttpError(400, "Escolha o cartão do gasto.");

  const card = await db.creditCard.findFirst({
    where: { id: creditCardId, houseId },
    select: { id: true, memberId: true, isArchived: true },
  });
  const canUse =
    card?.memberId === memberId ||
    (isShared && card?.id === current?.creditCardId);
  if (!card || !canUse) {
    throw new HttpError(400, "Cartão de crédito não encontrado.");
  }
  if (card.isArchived && card.id !== current?.creditCardId) {
    throw new HttpError(400, "Este cartão está arquivado.");
  }
  return { paymentMethod, card };
}

async function resolvePayer(
  db: Database,
  houseId: string,
  memberId: string,
  data: SpendingInput,
  isShared: boolean,
  cardOwnerId: string | undefined,
  current?: SpendingRow,
) {
  if (cardOwnerId) return cardOwnerId;
  if (!isShared) return memberId;
  if (!data.paidByMemberId) {
    return current?.isPurchased ? current.paidByMemberId : memberId;
  }
  const member = await db.member.findFirst({
    where: { id: data.paidByMemberId, houseId },
    select: { id: true },
  });
  if (!member) throw new HttpError(400, "Morador não encontrado.");
  return member.id;
}

async function billingMonthOf(
  db: Database,
  houseId: string,
  payerId: string,
  day: string,
) {
  const payer = await db.member.findFirst({
    where: { id: payerId, houseId },
    select: { cycleStartDay: true },
  });
  return cycleMonthOfDay(day, payer?.cycleStartDay);
}

const categoryFields = (category: SpendingCategory) => ({
  spendingCategory: category,
  category: supplyCategoryOf(category),
});

const amountFields = (amount: number) => ({
  amount,
  actualCost: amount,
  estimatedCost: amount,
});

const dateFields = (day: string) => ({
  spentAt: dateOfDay(day),
  purchasedAt: noonOfDay(day),
  needsDateReview: false,
});

export class SpendingService {
  async list(houseId: string, memberId: string, query: SpendingQuery) {
    const rows = await prisma.supplyChecklist.findMany({
      where: {
        houseId,
        isPurchased: true,
        ...scopeFilter(query.scope, memberId),
        billingMonth: query.month,
        spendingCategory: query.category,
        paymentMethod: query.paymentMethod,
        creditCardId: query.creditCardId,
        needsDateReview: query.needsDateReview,
      },
      include,
      orderBy: [{ spentAt: { sort: "desc", nulls: "last" } }, { id: "desc" }],
    });
    return rows.map(serialize);
  }

  async listPending(houseId: string, memberId: string) {
    const rows = await prisma.supplyChecklist.findMany({
      where: { houseId, isPurchased: false, ...visibleTo(memberId) },
      include,
      orderBy: [{ billingMonth: "desc" }, { itemName: "asc" }, { id: "desc" }],
    });
    return rows.map(serialize);
  }

  async getById(houseId: string, memberId: string, id: string) {
    return serialize(await this.find(prisma, houseId, memberId, id));
  }

  async create(houseId: string, memberId: string, data: CreateSpendingInput) {
    return inTransaction(async (tx) => {
      const next = await this.resolve(tx, houseId, memberId, data);
      const category = categoryFields(data.spendingCategory);
      const dates = dateFields(data.spentAt);
      const row = {
        houseId,
        itemName: data.description,
        isPurchased: true,
        ...category,
        originalCategory: category.category,
        ...amountFields(data.amount),
        ...dates,
        ...next,
      };
      return this.write(
        tx,
        houseId,
        memberId,
        undefined,
        () => tx.supplyChecklist.create({ data: row, include }),
        row,
      );
    });
  }

  async update(
    houseId: string,
    memberId: string,
    id: string,
    data: UpdateSpendingInput,
  ) {
    return inTransaction(async (tx) => {
      const current = await this.findLocked(tx, houseId, memberId, id);
      if (!current.isPurchased) {
        throw new HttpError(
          400,
          "Este item ainda não foi comprado. Registre a compra primeiro.",
        );
      }
      return this.save(tx, houseId, memberId, current, data);
    });
  }

  async convert(
    houseId: string,
    memberId: string,
    id: string,
    data: ConvertSpendingInput,
  ) {
    return inTransaction(async (tx) => {
      const current = await this.findLocked(tx, houseId, memberId, id);
      if (current.isPurchased) {
        throw new HttpError(404, "Item pendente não encontrado.");
      }
      return this.save(tx, houseId, memberId, current, data);
    });
  }

  async delete(houseId: string, memberId: string, id: string) {
    return inTransaction(async (tx) => {
      const current = await this.findLocked(tx, houseId, memberId, id);
      await lockCards(tx, houseId, [current.creditCardId]);
      const impacts = await cardImpacts(tx, houseId, [current]);
      const before = await cardSnapshots(tx, houseId, impacts);
      await tx.supplyChecklist.delete({ where: { id } });
      const after = await cardSnapshots(tx, houseId, impacts);
      return {
        message: "Gasto excluído com sucesso.",
        warnings: spendingWarnings(memberId, impacts, before, after),
      };
    });
  }

  private async save(
    tx: Transaction,
    houseId: string,
    memberId: string,
    current: SpendingRow,
    data: UpdateSpendingInput,
  ) {
    const next = await this.resolve(tx, houseId, memberId, data, current);
    const day = data.spentAt ?? (data.confirmDate ? spentDay(current) : null);
    if (data.confirmDate && !day) {
      throw new HttpError(400, "Informe a data do gasto.");
    }
    const dates = day ? dateFields(day) : {};
    const knownCategory =
      current.spendingCategory ?? spendingCategoryOf(current.category);
    const changedCategory =
      data.spendingCategory && data.spendingCategory !== knownCategory;

    return this.write(
      tx,
      houseId,
      memberId,
      current,
      () =>
        tx.supplyChecklist.update({
          where: { id: current.id },
          data: {
            itemName: data.description,
            isPurchased: true,
            ...(changedCategory && data.spendingCategory
              ? categoryFields(data.spendingCategory)
              : { spendingCategory: knownCategory }),
            ...(data.amount === undefined ? {} : amountFields(data.amount)),
            ...dates,
            ...next,
          },
          include,
        }),
      { ...current, ...dates, ...next, isPurchased: true },
    );
  }

  private async resolve(
    tx: Transaction,
    houseId: string,
    memberId: string,
    data: SpendingInput & { confirmDate?: boolean },
    current?: SpendingRow,
  ) {
    const isShared = data.isShared ?? current?.isShared ?? true;
    const { paymentMethod, card } = await resolveCard(
      tx,
      houseId,
      memberId,
      data,
      isShared,
      current,
    );
    const paidByMemberId = await resolvePayer(
      tx,
      houseId,
      memberId,
      data,
      isShared,
      card?.memberId,
      current,
    );
    const creditCardId = card?.id ?? null;
    const day = data.spentAt ?? (current && spentDay(current));
    const keepsMonth =
      current?.isPurchased &&
      !data.spentAt &&
      !data.confirmDate &&
      creditCardId === current.creditCardId &&
      paidByMemberId === current.paidByMemberId;

    return {
      isShared,
      ownerMemberId: isShared ? null : memberId,
      paymentMethod,
      creditCardId,
      paidByMemberId,
      billingMonth:
        day && !keepsMonth
          ? await billingMonthOf(tx, houseId, paidByMemberId ?? memberId, day)
          : (current?.billingMonth ?? ""),
    };
  }

  private async write(
    tx: Transaction,
    houseId: string,
    memberId: string,
    current: SpendingRow | undefined,
    persist: () => Promise<SpendingRow>,
    next: Parameters<typeof cardImpacts>[2][number],
  ) {
    await lockCards(tx, houseId, [current?.creditCardId, next.creditCardId]);
    const impacts = await cardImpacts(
      tx,
      houseId,
      current ? [current, next] : [next],
    );
    const before = await cardSnapshots(tx, houseId, impacts);
    const saved = await persist();
    const after = await cardSnapshots(tx, houseId, impacts);
    return {
      ...serialize(saved),
      warnings: spendingWarnings(memberId, impacts, before, after),
    };
  }

  private async find(
    db: Database,
    houseId: string,
    memberId: string,
    id: string,
  ) {
    const row = await db.supplyChecklist.findFirst({
      where: { id, houseId, ...visibleTo(memberId) },
      include,
    });
    if (!row) throw new HttpError(404, "Gasto não encontrado.");
    return row;
  }

  private async findLocked(
    tx: Transaction,
    houseId: string,
    memberId: string,
    id: string,
  ) {
    await lockSupply(tx, houseId, id);
    return this.find(tx, houseId, memberId, id);
  }
}
