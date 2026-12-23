import { randomUUID } from "node:crypto";
import { prisma } from "../lib/prisma.js";
import {
  assertCardLimit,
  creditCardSummarySelect,
  resolveCreditCardId,
} from "./CreditCardService.js";
import { CreateDebtInput, UpdateDebtInput } from "../schemas/debt.schema.js";
import { monthFilter, shiftDate, shiftMonth } from "../utils/month.js";

const include = {
  debtorMember: { select: { id: true, name: true } },
  creditCard: { select: creditCardSummarySelect },
} as const;

/**
 * Regra de visibilidade: dívidas da casa ("family") aparecem para todos os
 * membros; dívidas pessoais ("individual") só para o dono (debtorMemberId).
 */
const visibleTo = (memberId: string) => ({
  OR: [{ type: "family" }, { debtorMemberId: memberId }],
});

export class DebtService {
  /**
   * Cria a dívida. Se for parcelada (ex.: parcela 2 de 4 em novembro), já cria
   * as parcelas seguintes nos meses seguintes (3/4 em dezembro, 4/4 em
   * janeiro), todas no mesmo grupo. Retorna a parcela do mês informado.
   */
  async create(houseId: string, memberId: string, data: CreateDebtInput) {
    const creditCardId = await resolveCreditCardId(
      houseId,
      memberId,
      data.creditCardId,
    );
    const base = {
      houseId,
      // Dívida pessoal é sempre de quem lançou.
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

    // A compra parcelada ocupa o limite com todas as parcelas que faltam.
    if (creditCardId) {
      const installments = n && t ? t - n + 1 : 1;
      await assertCardLimit(
        houseId,
        memberId,
        creditCardId,
        data.targetMonth,
        data.amount * installments,
      );
    }

    if (!n || !t) {
      return prisma.debt.create({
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
    const created = await prisma.$transaction(
      Array.from({ length: t - n + 1 }, (_, i) =>
        prisma.debt.create({
          data: {
            ...base,
            installmentNumber: n + i,
            installmentTotal: t,
            installmentGroupId,
            // As próximas parcelas sempre nascem em aberto.
            status: i === 0 ? data.status : "open",
            targetMonth: shiftMonth(data.targetMonth, i),
            dueDate: dueDate ? shiftDate(dueDate, i) : null,
          },
          include,
        }),
      ),
    );

    return created[0];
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

  /**
   * Atualiza a dívida. Em dívida parcelada, descrição, valor, tipo e dados de
   * quem recebe também valem para as parcelas seguintes que ainda não foram
   * pagas.
   */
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
    const creditCardId = await resolveCreditCardId(
      houseId,
      memberId,
      data.creditCardId,
      current.creditCardId,
    );
    await this.assertUpdateFitsCard(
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

    const [updated] = await prisma.$transaction([
      prisma.debt.update({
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
      }),
      ...(current.installmentGroupId &&
      current.installmentNumber != null &&
      Object.keys(shared).length > 1
        ? [
            prisma.debt.updateMany({
              where: {
                houseId,
                installmentGroupId: current.installmentGroupId,
                installmentNumber: { gt: current.installmentNumber },
                status: { not: "paid" },
              },
              data: shared,
            }),
          ]
        : []),
    ]);

    return updated;
  }

  /**
   * Confere o limite só se a dívida passar a pesar mais no cartão (trocou de
   * cartão ou aumentou). Soma as parcelas seguintes em aberto, porque elas
   * recebem a mesma mudança.
   */
  private async assertUpdateFitsCard(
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
    if (nextCardId === current.creditCardId && data.amount === undefined) return;

    const following =
      current.installmentGroupId && current.installmentNumber != null
        ? await prisma.debt.findMany({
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
    // Meio centavo de folga para a soma de decimais.
    if (after <= before + 0.005) return;

    await assertCardLimit(
      houseId,
      memberId,
      nextCardId,
      data.targetMonth ?? current.targetMonth,
      after,
      affected.map((d) => d.id),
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
    const originalDebt = await this.getById(houseId, memberId, id);

    const [updatedOriginal, newRolledDebt] = await prisma.$transaction([
      prisma.debt.update({
        where: { id },
        data: { status: "rolled_over" },
      }),
      prisma.debt.create({
        data: {
          houseId,
          debtorMemberId: originalDebt.debtorMemberId,
          title: `${originalDebt.title} (Rolado de ${originalDebt.targetMonth})`,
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
        },
        include,
      }),
    ]);

    return {
      originalDebt: updatedOriginal,
      newDebt: newRolledDebt,
    };
  }

  /**
   * Exclui a dívida. Com scope = "following" e dívida parcelada, exclui também
   * as parcelas seguintes.
   */
  async delete(
    houseId: string,
    memberId: string,
    id: string,
    scope: "single" | "following" = "single",
  ) {
    const debt = await this.getById(houseId, memberId, id);

    if (
      scope === "following" &&
      debt.installmentGroupId &&
      debt.installmentNumber != null
    ) {
      const { count } = await prisma.debt.deleteMany({
        where: {
          houseId,
          installmentGroupId: debt.installmentGroupId,
          OR: [
            { id },
            { installmentNumber: { gt: debt.installmentNumber } },
          ],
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
