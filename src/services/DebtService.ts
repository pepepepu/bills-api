import { randomUUID } from "node:crypto";
import { prisma } from "../lib/prisma.js";
import {
  type Transaction,
  inTransaction,
  lockCards,
} from "../lib/transaction.js";
import {
  assertCardLimit,
  creditCardSummarySelect,
  resolveCreditCardId,
} from "./CreditCardService.js";
import { CreateDebtInput, UpdateDebtInput } from "../schemas/debt.schema.js";
import { HttpError } from "../utils/httpError.js";
import { monthFilter, shiftDate, shiftMonth } from "../utils/month.js";

const include = {
  debtorMember: { select: { id: true, name: true } },
  creditCard: { select: creditCardSummarySelect },
} as const;

const visibleTo = (memberId: string) => ({
  OR: [{ type: "family" }, { debtorMemberId: memberId }],
});

export class DebtService {
  async create(houseId: string, memberId: string, data: CreateDebtInput) {
    return inTransaction(async (tx) => {
      const creditCardId = await resolveCreditCardId(
        houseId,
        memberId,
        data.creditCardId,
        null,
        tx,
      );
      const base = {
        houseId,
        debtorMemberId: data.type === "individual" ? memberId : null,
        title: data.title,
        amount: data.amount,
        type: data.type,
        creditorName: data.creditorName || null,
        creditorPixKey: data.creditorPixKey || null,
        creditCardId: creditCardId ?? null,
      };
      const dueDate = data.dueDate ? new Date(data.dueDate) : null;
      const n = data.installmentNumber ?? null;
      const t = data.installmentTotal ?? null;

      if (creditCardId) {
        const installments = n && t ? t - n + 1 : 1;
        await lockCards(tx, houseId, [creditCardId]);
        await assertCardLimit(
          houseId,
          memberId,
          creditCardId,
          data.targetMonth,
          data.amount * installments,
          [],
          tx,
        );
      }

      if (!n || !t) {
        return tx.debt.create({
          data: {
            ...base,
            status: data.status,
            targetMonth: data.targetMonth,
            dueDate,
          },
          include,
        });
      }

      const installmentGroupId = randomUUID();
      const created = [];
      for (let i = 0; i <= t - n; i += 1) {
        created.push(
          await tx.debt.create({
            data: {
              ...base,
              installmentNumber: n + i,
              installmentTotal: t,
              installmentGroupId,
              status: i === 0 ? data.status : "open",
              targetMonth: shiftMonth(data.targetMonth, i),
              dueDate: dueDate ? shiftDate(dueDate, i) : null,
            },
            include,
          }),
        );
      }

      return created[0];
    });
  }

  async list(
    houseId: string,
    memberId: string,
    targetMonth?: string | string[],
    type?: string,
  ) {
    return prisma.debt.findMany({
      where: {
        houseId,
        ...visibleTo(memberId),
        ...(targetMonth ? { targetMonth: monthFilter(targetMonth) } : {}),
        ...(type ? { type } : {}),
      },
      include,
      orderBy: { createdAt: "desc" },
    });
  }

  async getById(houseId: string, memberId: string, id: string) {
    const debt = await prisma.debt.findFirst({
      where: { id, houseId, ...visibleTo(memberId) },
      include,
    });

    if (!debt) {
      throw new Error("Dívida não encontrada.");
    }

    return debt;
  }

  async update(
    houseId: string,
    memberId: string,
    id: string,
    data: UpdateDebtInput,
  ) {
    const current = await this.getById(houseId, memberId, id);
    const nextType = data.type ?? current.type;
    const debtorMemberId =
      nextType === "individual"
        ? (current.type === "individual" && current.debtorMemberId) || memberId
        : null;
    if (data.type === "family" && (await this.isCardLoan(id))) {
      throw new HttpError(
        409,
        "O empréstimo usado na fatura é pessoal e não entra no rateio da casa.",
      );
    }
    return inTransaction(async (tx) => {
      const creditCardId = await resolveCreditCardId(
        houseId,
        memberId,
        data.creditCardId,
        current.creditCardId,
        tx,
      );
      await this.assertUpdateFitsCard(
        tx,
        houseId,
        memberId,
        current,
        data,
        creditCardId,
      );

      const shared = {
        debtorMemberId,
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.amount !== undefined ? { amount: data.amount } : {}),
        ...(data.type !== undefined ? { type: data.type } : {}),
        ...(data.creditorName !== undefined
          ? { creditorName: data.creditorName || null }
          : {}),
        ...(data.creditorPixKey !== undefined
          ? { creditorPixKey: data.creditorPixKey || null }
          : {}),
        ...(creditCardId !== undefined ? { creditCardId } : {}),
      };

      const updated = await tx.debt.update({
        where: { id },
        data: {
          ...shared,
          ...(data.status !== undefined ? { status: data.status } : {}),
          ...(data.targetMonth !== undefined
            ? { targetMonth: data.targetMonth }
            : {}),
          ...(data.dueDate !== undefined
            ? { dueDate: data.dueDate ? new Date(data.dueDate) : null }
            : {}),
        },
        include,
      });
      if (
        current.installmentGroupId &&
        current.installmentNumber != null &&
        Object.keys(shared).length > 1
      ) {
        await tx.debt.updateMany({
          where: {
            houseId,
            installmentGroupId: current.installmentGroupId,
            installmentNumber: { gt: current.installmentNumber },
            status: { not: "paid" },
          },
          data: shared,
        });
      }

      return updated;
    });
  }

  private async isCardLoan(id: string) {
    const payment = await prisma.creditCardPayment.findUnique({
      where: { linkedDebtId: id },
      select: { id: true },
    });
    return payment !== null;
  }

  private async assertUpdateFitsCard(
    db: Transaction,
    houseId: string,
    memberId: string,
    current: Awaited<ReturnType<DebtService["getById"]>>,
    data: UpdateDebtInput,
    creditCardId: string | null | undefined,
  ) {
    const nextCardId =
      creditCardId === undefined ? current.creditCardId : creditCardId;
    if (!nextCardId) return;
    if ((data.status ?? current.status) === "rolled_over") return;
    if (nextCardId === current.creditCardId && data.amount === undefined)
      return;

    const following =
      current.installmentGroupId && current.installmentNumber != null
        ? await db.debt.findMany({
            where: {
              houseId,
              installmentGroupId: current.installmentGroupId,
              installmentNumber: { gt: current.installmentNumber },
              status: { notIn: ["paid", "rolled_over"] },
            },
            select: { id: true, amount: true, creditCardId: true },
          })
        : [];
    const affected = [current, ...following];
    const before = affected
      .filter((d) => d.creditCardId === nextCardId)
      .reduce((acc, d) => acc + Number(d.amount), 0);
    const after =
      data.amount !== undefined
        ? data.amount * affected.length
        : affected.reduce((acc, d) => acc + Number(d.amount), 0);
    if (after <= before + 0.005) return;
    await lockCards(db, houseId, [nextCardId]);

    await assertCardLimit(
      houseId,
      memberId,
      nextCardId,
      data.targetMonth ?? current.targetMonth,
      after,
      affected.map((d) => d.id),
      db,
    );
  }

  async postpone(
    houseId: string,
    memberId: string,
    id: string,
    newDueDate: string,
  ) {
    await this.getById(houseId, memberId, id);

    return prisma.debt.update({
      where: { id },
      data: {
        dueDate: new Date(newDueDate),
        status: "postponed",
      },
      include,
    });
  }

  async rollover(
    houseId: string,
    memberId: string,
    id: string,
    nextMonth: string,
  ) {
    await this.getById(houseId, memberId, id);

    return inTransaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Debt" WHERE "id" = ${id} AND "houseId" = ${houseId} FOR UPDATE`;
      const original = await tx.debt.findUniqueOrThrow({
        where: { id },
        include: { rolledTo: { include } },
      });
      const title = `${original.title} (Rolado de ${original.targetMonth})`;
      const { rolledTo, ...originalDebt } = original;
      const existing =
        rolledTo ??
        (originalDebt.status === "rolled_over"
          ? await tx.debt.findFirst({
              where: {
                houseId,
                title,
                rolledFromId: null,
                type: originalDebt.type,
                debtorMemberId: originalDebt.debtorMemberId,
                targetMonth: { gt: originalDebt.targetMonth },
                createdAt: { gt: originalDebt.createdAt },
              },
              include,
              orderBy: { createdAt: "asc" },
            })
          : null);
      if (existing) {
        if (existing.targetMonth !== nextMonth) {
          throw new HttpError(
            409,
            `Esta dívida já foi passada para ${existing.targetMonth.split("-").reverse().join("/")}.`,
          );
        }
        const updated =
          originalDebt.status === "rolled_over"
            ? originalDebt
            : await tx.debt.update({
                where: { id },
                data: { status: "rolled_over" },
              });
        return { originalDebt: updated, newDebt: existing };
      }
      if (originalDebt.status === "paid") {
        throw new HttpError(400, "Esta dívida já foi paga.");
      }
      if (nextMonth <= originalDebt.targetMonth) {
        throw new HttpError(400, "Escolha um mês depois do mês da dívida.");
      }

      const updated = await tx.debt.update({
        where: { id },
        data: { status: "rolled_over" },
      });
      const newDebt = await tx.debt.create({
        data: {
          houseId,
          debtorMemberId: originalDebt.debtorMemberId,
          title,
          amount: originalDebt.amount,
          type: originalDebt.type,
          status: "open",
          targetMonth: nextMonth,
          installmentNumber: originalDebt.installmentNumber,
          installmentTotal: originalDebt.installmentTotal,
          installmentGroupId: originalDebt.installmentGroupId,
          creditorName: originalDebt.creditorName,
          creditorPixKey: originalDebt.creditorPixKey,
          creditCardId: originalDebt.creditCardId,
          rolledFromId: id,
        },
        include,
      });
      return { originalDebt: updated, newDebt };
    });
  }

  async delete(
    houseId: string,
    memberId: string,
    id: string,
    scope: "single" | "following" = "single",
  ) {
    const debt = await this.getById(houseId, memberId, id);
    if (await this.isCardLoan(id)) {
      throw new HttpError(
        409,
        "Esta dívida veio de um pagamento com dinheiro emprestado. Estorne o pagamento na fatura do cartão.",
      );
    }

    if (
      scope === "following" &&
      debt.installmentGroupId &&
      debt.installmentNumber != null
    ) {
      const { count } = await prisma.debt.deleteMany({
        where: {
          houseId,
          installmentGroupId: debt.installmentGroupId,
          OR: [{ id }, { installmentNumber: { gt: debt.installmentNumber } }],
        },
      });
      return {
        message:
          count > 1
            ? `${count} parcelas excluídas com sucesso.`
            : "Dívida excluída com sucesso.",
      };
    }

    await prisma.debt.delete({
      where: { id },
    });

    return { message: "Dívida excluída com sucesso." };
  }
}
