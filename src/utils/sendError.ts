import { Response } from "express";
import { ZodError } from "zod";
import { HttpError } from "./httpError.js";

export function sendError(res: Response, error: unknown, status = 400) {
  if (error instanceof ZodError) {
    const issue = error.issues[0];
    const field = issue?.path.join(".");
    return res.status(400).json({
      error: field ? `Campo inválido: ${field}.` : "Dados inválidos.",
    });
  }

  if (error instanceof HttpError) {
    return res.status(error.status).json({ error: error.message });
  }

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
