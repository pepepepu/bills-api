import { Response } from "express";
import { ZodError } from "zod";

/**
 * Responde um erro sem vazar detalhes internos.
 * - Validação (Zod): 400 com a primeira mensagem, em linguagem simples.
 * - Erros de banco/Prisma ou inesperados: 500 genérico; o detalhe fica só no log.
 * - Erros que os services lançam de propósito (new Error("...")): a mensagem deles.
 */
export function sendError(res: Response, error: unknown, status = 400) {
  if (error instanceof ZodError) {
    const issue = error.issues[0];
    const field = issue?.path.join(".");
    return res.status(400).json({
      error: field ? `Campo inválido: ${field}.` : "Dados inválidos.",
    });
  }

  // Só um `new Error(...)` puro é mensagem pensada para o usuário;
  // TypeError, PrismaClient*Error etc. são internos.
  const internal =
    !(error instanceof Error) || error.name !== "Error" || status >= 500;

  if (internal) {
    console.error(error);
    return res
      .status(status >= 500 ? status : 500)
      .json({ error: "Erro interno. Tente novamente em instantes." });
  }

  return res.status(status).json({ error: error.message });
}
