import { env } from "../config/env.js";

export const emailEnabled = () => !!env.RESEND_API_KEY;

/**
 * Envia um e-mail pela API HTTP da Resend (sem dependência extra).
 * Sem RESEND_API_KEY configurada, lança erro.
 */
export async function sendEmail(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
}) {
  if (!env.RESEND_API_KEY) {
    throw new Error("O envio de e-mails não está configurado no servidor.");
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [params.to],
      subject: params.subject,
      html: params.html,
      text: params.text,
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Falha ao enviar e-mail (${response.status}): ${body}`);
  }

  return (await response.json()) as { id: string };
}
