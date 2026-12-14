import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().default(3333),
  DATABASE_URL: z.string().url(),
  DIRECT_URL: z.string().url(),
  /** Gere com: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))" */
  JWT_SECRET: z.string().min(32),
  /** Origens do front aceitas pelo CORS, separadas por vírgula. */
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
  /** Chave de API do Brevo (https://brevo.com). Tem prioridade sobre a Resend. */
  BREVO_API_KEY: z.string().optional(),
  /** Remetente verificado no Brevo (ex.: bills.financas@gmail.com). */
  EMAIL_FROM_ADDRESS: z.string().email().optional(),
  /** Nome que aparece como remetente. */
  EMAIL_FROM_NAME: z.string().default("Bills"),
  /** Alternativa: chave da Resend (exige domínio próprio para enviar a outros). */
  RESEND_API_KEY: z.string().optional(),
  /** Remetente na Resend. Sem domínio próprio, use "Bills <onboarding@resend.dev>". */
  EMAIL_FROM: z.string().default("Bills <onboarding@resend.dev>"),
  /** Segredo que o agendador manda no header x-cron-secret. */
  CRON_SECRET: z.string().min(10).optional(),
  /** Link do botão "Abrir o Bills" nos e-mails. */
  APP_URL: z.string().url().optional(),
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
});

const _env = envSchema.safeParse(process.env);

if (!_env.success) {
  console.error("Variáveis de ambiente inválidas:", _env.error.format());
  throw new Error("Variáveis de ambiente inválidas.");
}

export const env = _env.data;
