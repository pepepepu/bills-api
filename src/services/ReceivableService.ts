import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import {
  CreateReceivableInput,
  ReceivableKind,
  ReceivableStatus,
  UpdateReceivableInput,
} from "../schemas/receivable.schema.js";
import { shiftDate } from "../utils/month.js";

const include = {
  installments: { orderBy: { number: "asc" } },
} as const;

type ReceivableWithInstallments = Prisma.ReceivableGetPayload<{
  include: typeof include;
}>;

const toCents = (v: number | Prisma.Decimal) => Math.round(Number(v) * 100);

/**
 * Divide o valor em parcelas mensais (2 casas; a última absorve os centavos).
 * As primeiras `paidCount` já nascem pagas.
 */
const buildInstallments = (
  amount: number,
  total: number,
  firstDueDate: Date,
  paidCount = 0,
) => {
  const cents = toCents(amount);
  const base = Math.floor(cents / total);
  const now = new Date();
  return Array.from({ length: total }, (_, i) => ({
    number: i + 1,
    amount: (i === total - 1 ? cents - base * (total - 1) : base) / 100,
    dueDate: shiftDate(firstDueDate, i),
    paidAt: i < paidCount ? now : null,
  }));
};

/** Acrescenta status e totais calculados a partir das parcelas. */
const withSummary = (r: ReceivableWithInstallments) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const paid = r.installments.filter((i) => i.paidAt);
  const open = r.installments.filter((i) => !i.paidAt);
  const receivedCents = paid.reduce((s, i) => s + toCents(i.amount), 0);
  const totalCents = toCents(r.amount);

  let status: ReceivableStatus = "open";
  if (open.length === 0) status = "paid";
  else if (open.some((i) => i.dueDate < today)) status = "overdue";
  else if (paid.length > 0) status = "partial";

  return {
    ...r,
    status,
    paidCount: paid.length,
    installmentTotal: r.installments.length,
    receivedAmount: receivedCents / 100,
    remainingAmount: (totalCents - receivedCents) / 100,
    nextDueDate: open[0]?.dueDate ?? null,
  };
};

export class ReceivableService {
  /** Só o dono vê os próprios valores a receber. */
  async list(
    houseId: string,
    memberId: string,
    kind?: ReceivableKind,
    status?: ReceivableStatus,
  ) {
    const items = await prisma.receivable.findMany({
      where: { houseId, memberId, ...(kind ? { kind } : {}) },
      include,
      orderBy: { createdAt: "desc" },
    });
    const summarized = items.map(withSummary);
    return status ? summarized.filter((r) => r.status === status) : summarized;
  }

  private async find(houseId: string, memberId: string, id: string) {
    const item = await prisma.receivable.findFirst({
      where: { id, houseId, memberId },
      include,
    });
    if (!item) throw new Error("Cobrança não encontrada.");
    return item;
  }

  async getById(houseId: string, memberId: string, id: string) {
    return withSummary(await this.find(houseId, memberId, id));
  }

  async create(houseId: string, memberId: string, data: CreateReceivableInput) {
    const amount = (toCents(data.originalAmount) - toCents(data.discount)) / 100;
    const created = await prisma.receivable.create({
      data: {
        houseId,
        memberId,
        kind: data.kind,
        debtorName: data.debtorName,
        debtorPhone: data.debtorPhone ?? null,
        title: data.title,
        originalAmount: data.originalAmount,
        discount: data.discount,
        amount,
        saleDate: data.saleDate ? new Date(data.saleDate) : null,
        paymentMethod: data.paymentMethod ?? null,
        notes: data.notes ?? null,
        installments: {
          create: buildInstallments(
            amount,
            data.installmentTotal,
            new Date(data.firstDueDate),
            data.paidInstallments,
          ),
        },
      },
      include,
    });
    return withSummary(created);
  }

  /**
   * Dados descritivos mudam sempre. Valor, desconto, parcelas e 1º vencimento
   * só mudam se nada foi pago ainda (aí as parcelas são recriadas).
   */
  async update(
    houseId: string,
    memberId: string,
    id: string,
    data: UpdateReceivableInput,
  ) {
    const current = await this.find(houseId, memberId, id);
    const first = current.installments[0];

    const originalAmount = data.originalAmount ?? Number(current.originalAmount);
    const discount = data.discount ?? Number(current.discount);
    const total = data.installmentTotal ?? current.installments.length;
    const firstDueDate = data.firstDueDate
      ? new Date(data.firstDueDate)
      : first.dueDate;

    // Reenviar os mesmos valores não conta como mudança.
    const financialChanged =
      toCents(originalAmount) !== toCents(current.originalAmount) ||
      toCents(discount) !== toCents(current.discount) ||
      total !== current.installments.length ||
      firstDueDate.getTime() !== first.dueDate.getTime();

    if (financialChanged) {
      if (current.installments.some((i) => i.paidAt)) {
        throw new Error(
          "Já há parcelas pagas: só dá para mudar os dados descritivos.",
        );
      }
      if (discount >= originalAmount) {
        throw new Error("O desconto deve ser menor que o valor.");
      }
    }

    const amount = (toCents(originalAmount) - toCents(discount)) / 100;

    const updated = await prisma.$transaction(async (tx) => {
      if (financialChanged) {
        await tx.receivableInstallment.deleteMany({ where: { receivableId: id } });
      }
      return tx.receivable.update({
        where: { id },
        data: {
          ...(data.kind !== undefined ? { kind: data.kind } : {}),
          ...(data.debtorName !== undefined ? { debtorName: data.debtorName } : {}),
          ...(data.debtorPhone !== undefined
            ? { debtorPhone: data.debtorPhone }
            : {}),
          ...(data.title !== undefined ? { title: data.title } : {}),
          ...(data.saleDate !== undefined
            ? { saleDate: data.saleDate ? new Date(data.saleDate) : null }
            : {}),
          ...(data.paymentMethod !== undefined
            ? { paymentMethod: data.paymentMethod }
            : {}),
          ...(data.notes !== undefined ? { notes: data.notes } : {}),
          ...(financialChanged
            ? {
                originalAmount,
                discount,
                amount,
                installments: {
                  create: buildInstallments(amount, total, firstDueDate),
                },
              }
            : {}),
        },
        include,
      });
    });
    return withSummary(updated);
  }

  /** Dá baixa na parcela ou estorna. */
  async toggleInstallment(
    houseId: string,
    memberId: string,
    id: string,
    installmentId: string,
  ) {
    const current = await this.find(houseId, memberId, id);
    const inst = current.installments.find((i) => i.id === installmentId);
    if (!inst) throw new Error("Parcela não encontrada.");
    await prisma.receivableInstallment.update({
      where: { id: installmentId },
      data: { paidAt: inst.paidAt ? null : new Date() },
    });
    return this.getById(houseId, memberId, id);
  }

  /** Quita tudo o que está em aberto. */
  async payAll(houseId: string, memberId: string, id: string) {
    await this.find(houseId, memberId, id);
    await prisma.receivableInstallment.updateMany({
      where: { receivableId: id, paidAt: null },
      data: { paidAt: new Date() },
    });
    return this.getById(houseId, memberId, id);
  }

  async delete(houseId: string, memberId: string, id: string) {
    await this.find(houseId, memberId, id);
    await prisma.receivable.delete({ where: { id } });
    return { message: "Cobrança excluída com sucesso." };
  }
}
