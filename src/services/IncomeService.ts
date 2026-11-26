import { prisma } from "../lib/prisma.js";
import {
  CreateIncomeInput,
  UpdateIncomeInput,
} from "../schemas/income.schema.js";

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
      },
      include,
    });
  }

  /** Entradas da casa no mês. Com memberId, só as daquele membro. */
  async list(houseId: string, billingMonth?: string, memberId?: string) {
    return prisma.income.findMany({
      where: {
        houseId,
        ...(billingMonth ? { billingMonth } : {}),
        ...(memberId ? { memberId } : {}),
      },
      include,
      orderBy: [{ kind: "desc" }, { createdAt: "asc" }],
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

  /** Só quem lançou a entrada pode mexer nela. */
  private async getOwned(houseId: string, memberId: string, id: string) {
    const income = await this.getById(houseId, id);
    if (income.memberId !== memberId) {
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
    await this.getOwned(houseId, memberId, id);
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
        })),
      });
    }

    return { copied: previous.length };
  }
}
