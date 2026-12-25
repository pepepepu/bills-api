import { prisma } from "../lib/prisma.js";
import {
  CreateIncomeInput,
  IncomeScope,
  UpdateIncomeInput,
} from "../schemas/income.schema.js";
import { monthFilter, shiftDate } from "../utils/month.js";

const monthsBetween = (from: string, to: string) => {
  const [fy, fm] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  return (ty - fy) * 12 + (tm - fm);
};

const include = {
  member: { select: { id: true, name: true } },
} as const;

const visibleTo = (memberId: string) => ({
  OR: [{ isShared: true }, { memberId, isShared: false }],
});

export class IncomeService {
  async create(houseId: string, memberId: string, data: CreateIncomeInput) {
    return prisma.income.create({
      data: {
        houseId,
        memberId,
        title: data.title,
        amount: data.amount,
        kind: data.kind,
        received: data.received,
        billingMonth: data.billingMonth,
        isShared: data.isShared,
        expectedDate: data.expectedDate ? new Date(data.expectedDate) : null,
      },
      include,
    });
  }

  async list(
    houseId: string,
    memberId: string,
    billingMonth?: string | string[],
    scope: IncomeScope = "all",
    kind?: string,
  ) {
    return prisma.income.findMany({
      where: {
        houseId,
        ...visibleTo(memberId),
        ...(billingMonth ? { billingMonth: monthFilter(billingMonth) } : {}),
        ...(scope === "mine" ? { memberId, isShared: false } : {}),
        ...(scope === "house" ? { isShared: true } : {}),
        ...(kind ? { kind } : {}),
      },
      include,
      orderBy: [
        { expectedDate: { sort: "asc", nulls: "last" } },
        { kind: "desc" },
        { createdAt: "asc" },
      ],
    });
  }

  async getById(houseId: string, memberId: string, id: string) {
    const income = await prisma.income.findFirst({
      where: { id, houseId, ...visibleTo(memberId) },
      include,
    });
    if (!income) throw new Error("Entrada não encontrada.");
    return income;
  }

  async update(
    houseId: string,
    memberId: string,
    id: string,
    data: UpdateIncomeInput,
  ) {
    const income = await this.getById(houseId, memberId, id);
    if (
      data.isShared !== undefined &&
      data.isShared !== income.isShared &&
      income.memberId !== memberId
    ) {
      throw new Error("Só quem lançou a entrada pode mudar se ela é da casa.");
    }
    return prisma.income.update({
      where: { id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.amount !== undefined ? { amount: data.amount } : {}),
        ...(data.kind !== undefined ? { kind: data.kind } : {}),
        ...(data.received !== undefined ? { received: data.received } : {}),
        ...(data.billingMonth !== undefined
          ? { billingMonth: data.billingMonth }
          : {}),
        ...(data.isShared !== undefined ? { isShared: data.isShared } : {}),
        ...(data.expectedDate !== undefined
          ? {
              expectedDate: data.expectedDate
                ? new Date(data.expectedDate)
                : null,
            }
          : {}),
      },
      include,
    });
  }

  async toggleReceived(houseId: string, memberId: string, id: string) {
    const income = await this.getById(houseId, memberId, id);
    return prisma.income.update({
      where: { id },
      data: { received: !income.received },
      include,
    });
  }

  async delete(houseId: string, memberId: string, id: string) {
    await this.getById(houseId, memberId, id);
    await prisma.income.delete({ where: { id } });
    return { message: "Entrada excluída com sucesso." };
  }

  async copyMonth(
    houseId: string,
    memberId: string,
    fromMonth: string,
    toMonth: string,
  ) {
    const previous = await prisma.income.findMany({
      where: {
        houseId,
        memberId,
        billingMonth: fromMonth,
        kind: { in: ["salary", "voucher"] },
      },
    });

    const delta = monthsBetween(fromMonth, toMonth);

    if (previous.length > 0) {
      await prisma.income.createMany({
        data: previous.map((p) => ({
          houseId,
          memberId,
          title: p.title,
          amount: p.amount,
          kind: p.kind,
          received: false,
          billingMonth: toMonth,
          isShared: p.isShared,
          expectedDate: p.expectedDate ? shiftDate(p.expectedDate, delta) : null,
        })),
      });
    }

    return { copied: previous.length };
  }
}
