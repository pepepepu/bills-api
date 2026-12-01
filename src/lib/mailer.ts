import { env } from "../config/env.js";

/**
 * Envio de e-mails. Usa o Brevo (https://brevo.com) quando BREVO_API_KEY
 * está configurada: dá para enviar de um Gmail verificado como remetente,
 * sem domínio próprio. Sem ela, cai na Resend (RESEND_API_KEY).
 */
export const emailEnabled = () => !!(env.BREVO_API_KEY || env.RESEND_API_KEY);

type Email = { to: string; subject: string; html: string; text: string };

async function sendWithBrevo(params: Email) {
  if (!env.EMAIL_FROM_ADDRESS) {
    throw new Error(
      "Configure EMAIL_FROM_ADDRESS com o e-mail verificado no Brevo.",
    );
  }

  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": env.BREVO_API_KEY!,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      sender: { name: env.EMAIL_FROM_NAME, email: env.EMAIL_FROM_ADDRESS },
      to: [{ email: params.to }],
      subject: params.subject,
      htmlContent: params.html,
      textContent: params.text,
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Falha ao enviar e-mail (Brevo ${response.status}): ${body}`);
  }

  return (await response.json()) as { messageId: string };
}

async function sendWithResend(params: Email) {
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
    throw new Error(`Falha ao enviar e-mail (Resend ${response.status}): ${body}`);
  }

  return (await response.json()) as { id: string };
}

export async function sendEmail(params: Email) {
  if (env.BREVO_API_KEY) return sendWithBrevo(params);
  if (env.RESEND_API_KEY) return sendWithResend(params);
  throw new Error("O envio de e-mails não está configurado no servidor.");
}
