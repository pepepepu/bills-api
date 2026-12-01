import { prisma } from "../lib/prisma.js";
import { env } from "../config/env.js";
import { sendEmail } from "../lib/mailer.js";
import {
  dueReminderEmail,
  type ReminderItem,
  type ReminderStage,
} from "../emails/dueReminder.js";
import { dateInCycle, shiftMonth } from "../utils/month.js";
import { activeIn } from "./SubscriptionService.js";

/** Fuso do app (Maceió, UTC-3). */
const TIME_ZONE = "America/Maceio";
/** Contas atrasadas há mais que isso não geram e-mail. */
const OVERDUE_LIMIT_DAYS = 15;
const DAY = 86_400_000;

/** "2026-12-01" de hoje no fuso do app. */
const todayISO = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

const daysBetween = (from: string, to: string) =>
  Math.round(
    (Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / DAY,
  );

type Member = {
  id: string;
  houseId: string;
  name: string;
  email: string;
  cycleStartDay: number;
  notifyDaysBefore: number;
  notifyOverdue: boolean;
};

type Pending = ReminderItem & { key: string };

export class NotificationService {
  /**
   * Contas, dívidas e assinaturas do membro ainda não pagas que vencem
   * hoje, nos próximos `notifyDaysBefore` dias ou (se ligado) já venceram.
   */
  async dueItems(member: Member): Promise<Pending[]> {
    const today = todayISO();
    const from = new Date(
      Date.parse(`${today}T00:00:00Z`) -
        (member.notifyOverdue ? OVERDUE_LIMIT_DAYS : 0) * DAY,
    );
    const to = new Date(
      Date.parse(`${today}T23:59:59Z`) + member.notifyDaysBefore * DAY,
    );

    const stageOf = (due: string): { stage: ReminderStage; days: number } | null => {
      const days = daysBetween(today, due);
      if (days === 0) return { stage: "today", days };
      if (days > 0 && days <= member.notifyDaysBefore) return { stage: "soon", days };
      if (days < 0 && member.notifyOverdue && -days <= OVERDUE_LIMIT_DAYS)
        return { stage: "overdue", days };
      return null;
    };

    const items: Pending[] = [];

    const [expenses, debts] = await Promise.all([
      prisma.expense.findMany({
        where: {
          houseId: member.houseId,
          status: "pending",
          dueDate: { gte: from, lte: to },
          OR: [
            { isShared: true },
            { ownerMemberId: member.id },
            { ownerMemberId: null, paidByMemberId: member.id },
            { ownerMemberId: null, paidByMemberId: null },
          ],
        },
      }),
      prisma.debt.findMany({
        where: {
          houseId: member.houseId,
          status: "open",
          dueDate: { gte: from, lte: to },
          OR: [{ type: "family" }, { debtorMemberId: member.id }],
        },
      }),
    ]);

    for (const e of expenses) {
      const due = e.dueDate!.toISOString().slice(0, 10);
      const s = stageOf(due);
      if (s)
        items.push({
          key: `expense:${e.id}`,
          kind: "expense",
          title: e.title,
          amount: Number(e.amount),
          dueDate: due,
          ...s,
        });
    }

    for (const d of debts) {
      const due = d.dueDate!.toISOString().slice(0, 10);
      const s = stageOf(due);
      if (s)
        items.push({
          key: `debt:${d.id}`,
          kind: "debt",
          title:
            d.installmentNumber && d.installmentTotal
              ? `${d.title} (${d.installmentNumber}/${d.installmentTotal})`
              : d.title,
          amount: Number(d.amount),
          dueDate: due,
          ...s,
        });
    }

    // Assinaturas: vencimento calculado na janela de pagamentos do membro.
    const thisMonth = today.slice(0, 7);
    const months = [-1, 0, 1, 2].map((d) => shiftMonth(thisMonth, d));
    for (const month of months) {
      const subs = await prisma.subscription.findMany({
        where: {
          houseId: member.houseId,
          AND: [
            { OR: [{ type: "family" }, { ownerMemberId: member.id }] },
            activeIn(month),
          ],
        },
        include: { payments: { where: { billingMonth: month } } },
      });
      for (const sub of subs) {
        if (sub.payments.length) continue;
        const due = dateInCycle(month, sub.billingDay, member.cycleStartDay)
          .toISOString()
          .slice(0, 10);
        const s = stageOf(due);
        if (s)
          items.push({
            key: `subscription:${sub.id}:${month}`,
            kind: "subscription",
            title: sub.title,
            amount: Number(sub.amount),
            dueDate: due,
            ...s,
          });
      }
    }

    return items.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }

  /**
   * Rodada diária (chamada pelo agendador): manda um e-mail por membro com
   * os avisos que ainda não foram enviados naquela etapa.
   */
  async runDueReminders() {
    const members = await prisma.member.findMany({
      where: { emailNotifications: true },
    });

    const report: { email: string; sent: number; error?: string }[] = [];

    for (const member of members) {
      try {
        const items = await this.dueItems(member);
        if (!items.length) continue;

        const already = await prisma.emailReminder.findMany({
          where: {
            memberId: member.id,
            OR: items.map((i) => ({ itemKey: i.key, stage: i.stage })),
          },
          select: { itemKey: true, stage: true },
        });
        const sent = new Set(already.map((r) => `${r.itemKey}|${r.stage}`));
        const fresh = items.filter((i) => !sent.has(`${i.key}|${i.stage}`));
        if (!fresh.length) continue;

        const email = dueReminderEmail({
          name: member.name,
          items: fresh,
          appUrl: env.APP_URL,
        });
        await sendEmail({ to: member.email, ...email });

        await prisma.emailReminder.createMany({
          data: fresh.map((i) => ({
            memberId: member.id,
            itemKey: i.key,
            stage: i.stage,
          })),
          skipDuplicates: true,
        });
        report.push({ email: member.email, sent: fresh.length });
      } catch (error) {
        report.push({
          email: member.email,
          sent: 0,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    return { checked: members.length, report };
  }

  /** E-mail de teste para o próprio usuário, com o que vence agora (ou um exemplo). */
  async sendTest(memberId: string) {
    const member = await prisma.member.findUniqueOrThrow({
      where: { id: memberId },
    });
    let items: ReminderItem[] = await this.dueItems({
      ...member,
      notifyDaysBefore: Math.max(member.notifyDaysBefore, 7),
      notifyOverdue: true,
    });
    if (!items.length) {
      const today = todayISO();
      const plus = (n: number) =>
        new Date(Date.parse(`${today}T12:00:00Z`) + n * DAY)
          .toISOString()
          .slice(0, 10);
      items = [
        { kind: "expense", title: "Energia", amount: 310.5, dueDate: today, stage: "today", days: 0 },
        { kind: "subscription", title: "Streaming", amount: 55.9, dueDate: plus(2), stage: "soon", days: 2 },
      ];
    }
    const email = dueReminderEmail({
      name: member.name,
      items,
      appUrl: env.APP_URL,
      test: true,
    });
    await sendEmail({ to: member.email, ...email });
    return { sent: true, to: member.email };
  }
}
