/**
 * E-mail de lembrete de vencimento no visual do Bills: fundo cinza-claro,
 * cartão branco arredondado, rosa do app e o logo "bills." em serifa.
 * Só tabelas e estilos inline, para funcionar no Gmail, Outlook e Apple Mail.
 */

export type ReminderKind = "expense" | "debt" | "subscription";
export type ReminderStage = "today" | "soon" | "overdue";

export interface ReminderItem {
  kind: ReminderKind;
  title: string;
  amount: number;
  /** "2026-12-05" */
  dueDate: string;
  stage: ReminderStage;
  /** dias até o vencimento (negativo = atrasada) */
  days: number;
}

const kinds: Record<ReminderKind, { label: string; color: string }> = {
  expense: { label: "Conta", color: "#0A6CF0" },
  debt: { label: "Dívida", color: "#8E3FD1" },
  subscription: { label: "Assinatura", color: "#1E9BB3" },
};

const sections: {
  stage: ReminderStage;
  title: string;
  color: string;
  soft: string;
}[] = [
  { stage: "overdue", title: "Atrasadas", color: "#FF3B30", soft: "#FFEDEC" },
  { stage: "today", title: "Vencem hoje", color: "#F2559F", soft: "#FDEAF3" },
  { stage: "soon", title: "Vencem em breve", color: "#5856D6", soft: "#EEEEFB" },
];

const brl = (n: number) =>
  n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const ddmm = (iso: string) => {
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
};

const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const when = (i: ReminderItem) =>
  i.stage === "today"
    ? "hoje"
    : i.stage === "overdue"
      ? `venceu ${ddmm(i.dueDate)} · ${-i.days} ${-i.days === 1 ? "dia" : "dias"} atrás`
      : `${ddmm(i.dueDate)} · em ${i.days} ${i.days === 1 ? "dia" : "dias"}`;

export function dueReminderSubject(items: ReminderItem[]) {
  const today = items.filter((i) => i.stage === "today");
  const overdue = items.filter((i) => i.stage === "overdue");
  if (items.length === 1) {
    const [i] = items;
    if (i.stage === "today") return `Sua conta vence hoje: ${i.title}`;
    if (i.stage === "overdue") return `Conta atrasada: ${i.title}`;
    return `Sua conta está vencendo: ${i.title} (${ddmm(i.dueDate)})`;
  }
  if (overdue.length) return `Você tem ${items.length} contas pedindo atenção`;
  if (today.length) return `${today.length === 1 ? "1 conta vence" : `${today.length} contas vencem`} hoje`;
  return `Suas contas estão vencendo: ${items.length} nos próximos dias`;
}

export function dueReminderEmail(opts: {
  name: string;
  items: ReminderItem[];
  appUrl?: string;
  test?: boolean;
}) {
  const { items, appUrl } = opts;
  const first = opts.name.trim().split(/\s+/)[0] || "você";
  const total = items.reduce((a, i) => a + i.amount, 0);
  const headline = items.some((i) => i.stage === "overdue")
    ? "Tem conta passando do prazo"
    : items.some((i) => i.stage === "today")
      ? "Tem conta vencendo hoje"
      : "Sua conta está vencendo";

  const rows = sections
    .map(({ stage, title, color, soft }) => {
      const list = items.filter((i) => i.stage === stage);
      if (!list.length) return "";
      const lines = list
        .map(
          (i) => `
          <tr>
            <td style="padding:12px 0;border-top:1px solid #EFEFF4;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
                <td width="40" valign="middle">
                  <div style="width:32px;height:32px;border-radius:10px;background:${kinds[i.kind].color};color:#fff;font:700 13px/32px -apple-system,'Segoe UI',Arial,sans-serif;text-align:center;">${esc(i.title.charAt(0).toUpperCase())}</div>
                </td>
                <td valign="middle" style="font-family:-apple-system,'Segoe UI',Arial,sans-serif;">
                  <div style="font-size:15px;font-weight:600;color:#1C1C1E;">${esc(i.title)}</div>
                  <div style="font-size:12px;color:rgba(60,60,67,0.6);margin-top:2px;">${kinds[i.kind].label} · ${when(i)}</div>
                </td>
                <td valign="middle" align="right" style="font-family:-apple-system,'Segoe UI',Arial,sans-serif;font-size:15px;font-weight:700;color:#1C1C1E;white-space:nowrap;">${brl(i.amount)}</td>
              </tr></table>
            </td>
          </tr>`,
        )
        .join("");
      return `
        <tr><td style="padding:18px 0 4px;">
          <span style="display:inline-block;padding:4px 10px;border-radius:999px;background:${soft};color:${color};font:600 12px -apple-system,'Segoe UI',Arial,sans-serif;">${title}</span>
        </td></tr>
        ${lines}`;
    })
    .join("");

  const button = appUrl
    ? `<tr><td align="center" style="padding:26px 0 6px;">
        <a href="${esc(appUrl)}" style="display:inline-block;padding:14px 28px;border-radius:999px;background:#F2559F;background-image:linear-gradient(135deg,#FF6FB1 0%,#F2559F 50%,#D9468E 100%);color:#fff;text-decoration:none;font:600 15px -apple-system,'Segoe UI',Arial,sans-serif;box-shadow:0 6px 16px rgba(242,85,159,0.35);">Abrir o Bills</a>
      </td></tr>`
    : "";

  const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(headline)}</title></head>
<body style="margin:0;padding:0;background:#F2F2F7;">
  <div style="display:none;max-height:0;overflow:hidden;">${esc(dueReminderSubject(items))} · total ${brl(total)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F2F2F7;background-image:radial-gradient(circle at 0% 0%,#FBD3E6 0%,rgba(242,242,247,0) 45%),radial-gradient(circle at 100% 100%,#D6F0F4 0%,rgba(242,242,247,0) 45%);">
    <tr><td align="center" style="padding:32px 16px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
        <tr><td style="padding:0 6px 18px;">
          <span style="font:700 32px/1 Georgia,'Times New Roman',serif;color:#1C1C1E;letter-spacing:-0.5px;">bills</span><span style="font:700 32px/1 Georgia,serif;color:#F2559F;">.</span>
        </td></tr>
        <tr><td style="background:#FFFFFF;border-radius:24px;padding:28px 24px 22px;box-shadow:0 10px 30px rgba(60,40,120,0.08);">
          ${opts.test ? `<div style="margin-bottom:14px;padding:8px 12px;border-radius:12px;background:#FFF4E5;color:#B25E00;font:500 12px -apple-system,'Segoe UI',Arial,sans-serif;">E-mail de teste: é assim que seus lembretes vão chegar.</div>` : ""}
          <div style="font:500 14px -apple-system,'Segoe UI',Arial,sans-serif;color:rgba(60,60,67,0.6);">Oi, ${esc(first)} 👋</div>
          <div style="font:800 26px/1.15 -apple-system,'Segoe UI',Arial,sans-serif;color:#1C1C1E;letter-spacing:-0.6px;margin-top:6px;">${headline}</div>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:18px;"><tr>
            <td style="border-radius:18px;padding:16px 18px;background:#F2559F;background-image:linear-gradient(135deg,#FF6FB1 0%,#F2559F 50%,#D9468E 100%);">
              <div style="font:500 12px -apple-system,'Segoe UI',Arial,sans-serif;color:rgba(255,255,255,0.85);">Total para separar</div>
              <div style="font:800 28px/1.2 -apple-system,'Segoe UI',Arial,sans-serif;color:#fff;letter-spacing:-0.5px;">${brl(total)}</div>
              <div style="font:500 12px -apple-system,'Segoe UI',Arial,sans-serif;color:rgba(255,255,255,0.85);">${items.length} ${items.length === 1 ? "item" : "itens"}</div>
            </td>
          </tr></table>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}${button}</table>
        </td></tr>
        <tr><td align="center" style="padding:18px 12px 0;font:400 12px/1.5 -apple-system,'Segoe UI',Arial,sans-serif;color:rgba(60,60,67,0.6);">
          Você recebe este e-mail porque ativou os lembretes em Configurações no Bills.<br>Para parar, é só desligar por lá. Este é um e-mail automático: não precisa responder.
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;

  const text = [
    `Oi, ${first}! ${headline}.`,
    "",
    ...items.map(
      (i) => `- ${i.title} (${kinds[i.kind].label}): ${brl(i.amount)} · ${when(i)}`,
    ),
    "",
    `Total: ${brl(total)}`,
    appUrl ? `Abrir o Bills: ${appUrl}` : "",
  ].join("\n");

  return { subject: dueReminderSubject(items), html, text };
}
