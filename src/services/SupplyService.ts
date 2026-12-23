import { prisma } from "../lib/prisma.js";
import { monthFilter } from "../utils/month.js";
import {
  assertCardLimit,
  assertCreditCardOwner,
  creditCardSummarySelect,
  resolveCreditCardId,
  supplyCost,
} from "./CreditCardService.js";
import {
  CreateSupplyInput,
  SUPPLY_CATEGORIES,
  UpdateSupplyInput,
} from "../schemas/supply.schema.js";

const include = {
  creditCard: { select: creditCardSummarySelect },
} as const;

/** Compra pessoal só aparece para quem lançou. */
const visibleTo = (memberId: string) => ({
  OR: [{ isShared: true }, { ownerMemberId: memberId }],
});

const plain = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();

/**
 * Categoria da lista fixa (aceita sem acento ou em outra caixa). Item antigo
 * com categoria fora da lista pode continuar com ela.
 */
function resolveCategory(next: string, current?: string) {
  if (next === current) return next;
  const found = SUPPLY_CATEGORIES.find((c) => plain(c) === plain(next));
  if (!found) throw new Error("Escolha uma categoria da lista.");
  return found;
}

/** Forma de pagamento e cartão sempre combinando: só "card" tem cartão. */
async function resolvePayment(
  houseId: string,
  memberId: string,
  data: Pick<UpdateSupplyInput, "paymentMethod" | "creditCardId">,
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
    )) ?? (data.creditCardId === undefined ? current?.creditCardId : null);
  if (!creditCardId) throw new Error("Escolha o cartão da compra.");
  return { paymentMethod, creditCardId };
}

/** Data em que a compra passou a valer (ou a valer no cartão atual). */
function purchaseDate(
  current: { isPurchased: boolean; creditCardId: string | null },
  isPurchased: boolean,
  creditCardId: string | null,
) {
  if (!isPurchased) return { purchasedAt: null };
  const changed =
    !current.isPurchased || creditCardId !== current.creditCardId;
  return changed ? { purchasedAt: new Date() } : {};
}

export class SupplyService {
  async create(houseId: string, memberId: string, data: CreateSupplyInput) {
    const category = resolveCategory(data.category);
    const payment = await resolvePayment(houseId, memberId, data);
    if (payment.creditCardId) {
      await assertCardLimit(
        houseId,
        memberId,
        payment.creditCardId,
        data.billingMonth,
        supplyCost(data),
      );
    }

    return prisma.supplyChecklist.create({
      data: {
        houseId,
        itemName: data.itemName,
        category,
        estimatedCost: data.estimatedCost,
        actualCost: data.actualCost,
        isPurchased: data.isPurchased,
        purchasedAt: data.isPurchased ? new Date() : null,
        billingMonth: data.billingMonth,
        isShared: data.isShared,
        ownerMemberId: data.isShared ? null : memberId,
        ...payment,
      },
      include,
    });
  }

  async list(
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

  async getById(houseId: string, memberId: string, id: string) {
    const item = await prisma.supplyChecklist.findFirst({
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

  async update(
    houseId: string,
    memberId: string,
    id: string,
    data: UpdateSupplyInput,
  ) {
    const current = await this.getById(houseId, memberId, id);
    const payment = await resolvePayment(houseId, memberId, data, current);

    // Tornar pessoal uma compra no cartão de outra pessoa a esconderia dela.
    if (data.isShared === false && payment.creditCardId) {
      await assertCreditCardOwner(houseId, memberId, payment.creditCardId);
    }

    // Confere o limite se trocou de cartão, encareceu ou acabou de ser comprada.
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
      await assertCardLimit(
        houseId,
        memberId,
        payment.creditCardId,
        data.billingMonth ?? current.billingMonth,
        cost,
        [id],
      );
    }

    return prisma.supplyChecklist.update({
      where: { id },
      data: {
        ...(data.itemName !== undefined ? { itemName: data.itemName } : {}),
        ...(data.category !== undefined
          ? { category: resolveCategory(data.category, current.category) }
          : {}),
        ...(data.estimatedCost !== undefined
          ? { estimatedCost: data.estimatedCost }
          : {}),
        ...(data.actualCost !== undefined
          ? { actualCost: data.actualCost }
          : {}),
        ...(data.isPurchased !== undefined
          ? { isPurchased: data.isPurchased }
          : {}),
        ...(data.billingMonth !== undefined
          ? { billingMonth: data.billingMonth }
          : {}),
        ...(data.isShared !== undefined
          ? {
              isShared: data.isShared,
              ownerMemberId: data.isShared ? null : memberId,
            }
          : {}),
        ...payment,
        ...purchaseDate(
          current,
          data.isPurchased ?? current.isPurchased,
          payment.creditCardId,
        ),
      },
      include,
    });
  }

  async togglePurchased(
    houseId: string,
    memberId: string,
    id: string,
    actualCost?: number,
  ) {
    const item = await this.getById(houseId, memberId, id);

    if (item.creditCardId && !item.isPurchased) {
      await assertCardLimit(
        houseId,
        memberId,
        item.creditCardId,
        item.billingMonth,
        supplyCost({ ...item, actualCost: actualCost ?? item.actualCost }),
      );
    }

    return prisma.supplyChecklist.update({
      where: { id },
      data: {
        isPurchased: !item.isPurchased,
        purchasedAt: item.isPurchased ? null : new Date(),
        ...(actualCost !== undefined ? { actualCost } : {}),
      },
      include,
    });
  }

  async delete(houseId: string, memberId: string, id: string) {
    await this.getById(houseId, memberId, id);

    await prisma.supplyChecklist.delete({
      where: { id },
    });

    return { message: "Item excluído com sucesso." };
  }
}
