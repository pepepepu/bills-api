import { prisma } from "../lib/prisma.js";
import { monthFilter } from "../utils/month.js";
import {
  CreateSupplyInput,
  UpdateSupplyInput,
} from "../schemas/supply.schema.js";

export class SupplyService {
  async create(houseId: string, data: CreateSupplyInput) {
    return prisma.supplyChecklist.create({
      data: {
        houseId,
        itemName: data.itemName,
        category: data.category,
        estimatedCost: data.estimatedCost,
        actualCost: data.actualCost,
        isPurchased: data.isPurchased,
        billingMonth: data.billingMonth,
        paymentMethod: data.paymentMethod,
      },
    });
  }

  async list(houseId: string, billingMonth?: string | string[]) {
    return prisma.supplyChecklist.findMany({
      where: {
        houseId,
        ...(billingMonth ? { billingMonth: monthFilter(billingMonth) } : {}),
      },
      orderBy: [
        { isPurchased: "asc" },
        { category: "asc" },
        { itemName: "asc" },
      ],
    });
  }

  async getById(houseId: string, id: string) {
    const item = await prisma.supplyChecklist.findFirst({
      where: {
        id,
        houseId,
      },
    });

    if (!item) {
      throw new Error("Item de suprimento não encontrado.");
    }

    return item;
  }

  async update(houseId: string, id: string, data: UpdateSupplyInput) {
    await this.getById(houseId, id);

    return prisma.supplyChecklist.update({
      where: { id },
      data: {
        ...(data.itemName !== undefined ? { itemName: data.itemName } : {}),
        ...(data.category !== undefined ? { category: data.category } : {}),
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
        ...(data.paymentMethod !== undefined
          ? { paymentMethod: data.paymentMethod }
          : {}),
      },
    });
  }

  async togglePurchased(houseId: string, id: string, actualCost?: number) {
    const item = await this.getById(houseId, id);

    return prisma.supplyChecklist.update({
      where: { id },
      data: {
        isPurchased: !item.isPurchased,
        ...(actualCost !== undefined ? { actualCost } : {}),
      },
    });
  }

  async delete(houseId: string, id: string) {
    await this.getById(houseId, id);

    await prisma.supplyChecklist.delete({
      where: { id },
    });

    return { message: "Item excluído com sucesso." };
  }
}
