import { prisma } from "../lib/prisma.js";
import {
  CreateIncomeInput,
  IncomeScope,
  UpdateIncomeInput,
} from "../schemas/income.schema.js";
import { monthFilter, shiftDate } from "../utils/month.js";

/** Meses entre "2026-11" e "2027-01" (= 2). */
const monthsBetween = (from: string, to: string) => {
  const [fy, fm] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  return (ty - fy) * 12 + (tm - fm);
};

const include = {
  member: { select: { id: true, name: true } },
} as const;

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

  /**
   * Entradas da casa no mês.
   * scope "mine": só as pessoais do membro · "house": só as da casa ·
   * "available": as pessoais do membro + as da casa (cálculos do saldo) ·
   * "all" (padrão): todas da casa (a tela de Compras soma os vales de todos).
   */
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
        ...(billingMonth ? { billingMonth: monthFilter(billingMonth) } : {}),
        ...(scope === "mine" ? { memberId, isShared: false } : {}),
        ...(scope === "house" ? { isShared: true } : {}),
        ...(scope === "available"
          ? { OR: [{ memberId, isShared: false }, { isShared: true }] }
          : {}),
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

  async getById(houseId: string, id: string) {
    const income = await prisma.income.findFirst({
      where: { id, houseId },
      include,
    });
    if (!income) throw new Error("Entrada não encontrada.");
    return income;
  }

  /**
   * Entrada pessoal: só quem lançou mexe. Entrada da casa (isShared):
   * qualquer morador mexe.
   */
  private async getOwned(houseId: string, memberId: string, id: string) {
    const income = await this.getById(houseId, id);
    if (!income.isShared && income.memberId !== memberId) {
      throw new Error("Só quem lançou a entrada pode alterá-la.");
    }
    return income;
  }

  async update(
    houseId: string,
    memberId: string,
    id: string,
    data: UpdateIncomeInput,
  ) {
    const income = await this.getOwned(houseId, memberId, id);
    // Trocar entre pessoal e da casa: só quem lançou.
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
    const income = await this.getOwned(houseId, memberId, id);
    return prisma.income.update({
      where: { id },
      data: { received: !income.received },
      include,
    });
  }

  async delete(houseId: string, memberId: string, id: string) {
    await this.getOwned(houseId, memberId, id);
    await prisma.income.delete({ where: { id } });
    return { message: "Entrada excluída com sucesso." };
  }

  /**
   * Copia as entradas fixas (salário e vales) do membro de um mês para outro.
   * Extras são variáveis e não são copiados.
   */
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

    // A previsão anda junto com o mês (normalmente +1).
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
