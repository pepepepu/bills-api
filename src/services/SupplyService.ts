import type { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import {
  type Database,
  type Transaction,
  inTransaction,
  lockCards,
  lockSupply,
} from "../lib/transaction.js";
import { localDayKey, monthFilter } from "../utils/month.js";
import {
  dateOfDay,
  plainText,
  spendingCategoryOf,
  spentDay,
  supplyCost,
  visibleTo,
} from "../utils/spending.js";
import {
  assertCardLimit,
  assertCreditCardOwner,
  creditCardSummarySelect,
  resolveCreditCardId,
} from "./CreditCardService.js";
import {
  CreateSupplyInput,
  SUPPLY_CATEGORIES,
  UpdateSupplyInput,
} from "../schemas/supply.schema.js";

const include = {
  creditCard: { select: creditCardSummarySelect },
} as const;

type SupplyRow = Prisma.SupplyChecklistGetPayload<{ include: typeof include }>;

export const toLegacySupply = (row: SupplyRow) => ({
  id: row.id,
  houseId: row.houseId,
  itemName: row.itemName,
  category: row.category,
  estimatedCost: row.estimatedCost,
  actualCost: row.actualCost,
  isPurchased: row.isPurchased,
  purchasedAt: row.purchasedAt,
  billingMonth: row.billingMonth,
  isShared: row.isShared,
  ownerMemberId: row.ownerMemberId,
  paymentMethod: row.paymentMethod,
  creditCardId: row.creditCardId,
  creditCard: row.creditCard,
});

function resolveCategory(next: string, current?: string) {
  if (next === current) return next;
  const found = SUPPLY_CATEGORIES.find((c) => plainText(c) === plainText(next));
  if (!found) throw new Error("Escolha uma categoria da lista.");
  return found;
}

function categoryFields(
  category: string,
  current?: { category: string; spendingCategory: string | null },
) {
  if (category === current?.category && current.spendingCategory) return {};
  return {
    category,
    originalCategory: category,
    spendingCategory: spendingCategoryOf(category),
  };
}

async function resolvePayment(
  houseId: string,
  memberId: string,
  data: Pick<UpdateSupplyInput, "paymentMethod" | "creditCardId">,
  db: Database,
  current?: { paymentMethod: string; creditCardId: string | null },
) {
  let paymentMethod = data.paymentMethod ?? current?.paymentMethod ?? "cash";
  if (!data.paymentMethod) {
    if (data.creditCardId) paymentMethod = "card";
    if (data.creditCardId === null && paymentMethod === "card") {
      paymentMethod = "cash";
    }
  }
  if (paymentMethod !== "card") return { paymentMethod, creditCardId: null };

  const creditCardId =
    (await resolveCreditCardId(
      houseId,
      memberId,
      data.creditCardId,
      current?.creditCardId,
      db,
    )) ?? (data.creditCardId === undefined ? current?.creditCardId : null);
  if (!creditCardId) throw new Error("Escolha o cartão da compra.");
  return { paymentMethod, creditCardId };
}

async function resolvePayer(
  db: Database,
  houseId: string,
  memberId: string,
  item: {
    creditCardId: string | null;
    isShared: boolean;
    ownerMemberId: string | null;
  },
  known: string | null,
) {
  if (item.creditCardId) {
    const card = await db.creditCard.findFirst({
      where: { id: item.creditCardId, houseId },
      select: { memberId: true },
    });
    return card?.memberId ?? known;
  }
  return item.isShared ? known : (item.ownerMemberId ?? memberId);
}

const notPurchased = {
  purchasedAt: null,
  spentAt: null,
  amount: null,
  paidByMemberId: null,
  needsDateReview: false,
};

function purchaseDates(current?: {
  isPurchased: boolean;
  purchasedAt: Date | null;
  spentAt: Date | null;
}) {
  const day = current?.isPurchased ? spentDay(current) : null;
  if (day) return { spentAt: dateOfDay(day) };
  const now = new Date();
  return { purchasedAt: now, spentAt: dateOfDay(localDayKey(now)) };
}

export class SupplyService {
  async create(houseId: string, memberId: string, data: CreateSupplyInput) {
    const category = resolveCategory(data.category);
    const item = await inTransaction(async (tx) => {
      const payment = await resolvePayment(houseId, memberId, data, tx);
      if (payment.creditCardId) {
        await lockCards(tx, houseId, [payment.creditCardId]);
        await assertCardLimit(
          houseId,
          memberId,
          payment.creditCardId,
          data.billingMonth,
          supplyCost(data),
          [],
          tx,
        );
      }
      const ownership = {
        isShared: data.isShared,
        ownerMemberId: data.isShared ? null : memberId,
      };

      return tx.supplyChecklist.create({
        data: {
          houseId,
          itemName: data.itemName,
          category,
          originalCategory: category,
          spendingCategory: spendingCategoryOf(category),
          estimatedCost: data.estimatedCost,
          actualCost: data.actualCost,
          isPurchased: data.isPurchased,
          billingMonth: data.billingMonth,
          ...ownership,
          ...payment,
          ...(data.isPurchased
            ? {
                ...purchaseDates(),
                amount: supplyCost(data),
                paidByMemberId: await resolvePayer(
                  tx,
                  houseId,
                  memberId,
                  { ...ownership, ...payment },
                  memberId,
                ),
              }
            : notPurchased),
        },
        include,
      });
    });
    return toLegacySupply(item);
  }

  async listRows(
    houseId: string,
    memberId: string,
    billingMonth?: string | string[],
  ) {
    return prisma.supplyChecklist.findMany({
      where: {
        houseId,
        ...visibleTo(memberId),
        ...(billingMonth ? { billingMonth: monthFilter(billingMonth) } : {}),
      },
      include,
      orderBy: [
        { isPurchased: "asc" },
        { category: "asc" },
        { itemName: "asc" },
      ],
    });
  }

  async list(
    houseId: string,
    memberId: string,
    billingMonth?: string | string[],
  ) {
    const rows = await this.listRows(houseId, memberId, billingMonth);
    return rows.map(toLegacySupply);
  }

  private async find(
    db: Database,
    houseId: string,
    memberId: string,
    id: string,
  ) {
    const item = await db.supplyChecklist.findFirst({
      where: {
        id,
        houseId,
        ...visibleTo(memberId),
      },
      include,
    });

    if (!item) {
      throw new Error("Item de suprimento não encontrado.");
    }

    return item;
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

  async getById(houseId: string, memberId: string, id: string) {
    return toLegacySupply(await this.find(prisma, houseId, memberId, id));
  }

  async update(
    houseId: string,
    memberId: string,
    id: string,
    data: UpdateSupplyInput,
  ) {
    const item = await inTransaction(async (tx) => {
      const current = await this.findLocked(tx, houseId, memberId, id);
      const payment = await resolvePayment(
        houseId,
        memberId,
        data,
        tx,
        current,
      );

      if (data.isShared === false && payment.creditCardId) {
        await assertCreditCardOwner(
          houseId,
          memberId,
          payment.creditCardId,
          tx,
        );
      }

      const isPurchased = data.isPurchased ?? current.isPurchased;
      const cost = supplyCost({
        actualCost: data.actualCost ?? current.actualCost,
        estimatedCost: data.estimatedCost ?? current.estimatedCost,
      });
      if (
        payment.creditCardId &&
        (payment.creditCardId !== current.creditCardId ||
          cost > supplyCost(current) ||
          (data.isPurchased && !current.isPurchased))
      ) {
        await lockCards(tx, houseId, [payment.creditCardId]);
        await assertCardLimit(
          houseId,
          memberId,
          payment.creditCardId,
          data.billingMonth ?? current.billingMonth,
          cost,
          [id],
          tx,
        );
      }

      const ownership =
        data.isShared === undefined
          ? {
              isShared: current.isShared,
              ownerMemberId: current.ownerMemberId,
            }
          : {
              isShared: data.isShared,
              ownerMemberId: data.isShared ? null : memberId,
            };

      return tx.supplyChecklist.update({
        where: { id },
        data: {
          itemName: data.itemName,
          estimatedCost: data.estimatedCost,
          actualCost: data.actualCost,
          billingMonth: data.billingMonth,
          isPurchased,
          ...categoryFields(
            data.category === undefined
              ? current.category
              : resolveCategory(data.category, current.category),
            current,
          ),
          ...ownership,
          ...payment,
          ...(isPurchased
            ? {
                ...purchaseDates(current),
                amount: cost,
                needsDateReview: false,
                paidByMemberId: await resolvePayer(
                  tx,
                  houseId,
                  memberId,
                  { ...ownership, ...payment },
                  current.isPurchased ? current.paidByMemberId : memberId,
                ),
              }
            : notPurchased),
        },
        include,
      });
    });
    return toLegacySupply(item);
  }

  async togglePurchased(
    houseId: string,
    memberId: string,
    id: string,
    actualCost?: number,
  ) {
    const updated = await inTransaction(async (tx) => {
      const item = await this.findLocked(tx, houseId, memberId, id);
      const cost = supplyCost({
        ...item,
        actualCost: actualCost ?? item.actualCost,
      });

      if (item.creditCardId && !item.isPurchased) {
        await lockCards(tx, houseId, [item.creditCardId]);
        await assertCardLimit(
          houseId,
          memberId,
          item.creditCardId,
          item.billingMonth,
          cost,
          [],
          tx,
        );
      }

      return tx.supplyChecklist.update({
        where: { id },
        data: {
          isPurchased: !item.isPurchased,
          actualCost,
          ...categoryFields(item.category, item),
          ...(item.isPurchased
            ? notPurchased
            : {
                ...purchaseDates(),
                amount: cost,
                needsDateReview: false,
                paidByMemberId: await resolvePayer(
                  tx,
                  houseId,
                  memberId,
                  item,
                  memberId,
                ),
              }),
        },
        include,
      });
    });
    return toLegacySupply(updated);
  }

  async delete(houseId: string, memberId: string, id: string) {
    await this.getById(houseId, memberId, id);

    await prisma.supplyChecklist.delete({
      where: { id },
    });

    return { message: "Item excluído com sucesso." };
  }
}
