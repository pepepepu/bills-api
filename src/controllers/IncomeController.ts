import { Request, Response } from "express";
import { IncomeService } from "../services/IncomeService.js";
import {
  copyIncomesSchema,
  createIncomeSchema,
  incomeKind,
  incomeScope,
  updateIncomeSchema,
} from "../schemas/income.schema.js";

const incomeService = new IncomeService();

/** Pega casa e membro do token ou responde 401. */
function auth(req: Request, res: Response) {
  const houseId = req.user?.houseId;
  const memberId = req.user?.sub;
  if (!houseId || !memberId) {
    res.status(401).json({ error: "Sessão inválida." });
    return null;
  }
  return { houseId, memberId };
}

const status = (error: any) =>
  /não encontrada/i.test(error?.message ?? "")
    ? 404
    : /Só quem/i.test(error?.message ?? "")
      ? 403
      : 400;

export class IncomeController {
  async create(req: Request, res: Response) {
    const ids = auth(req, res);
    if (!ids) return;
    try {
      const data = createIncomeSchema.parse(req.body);
      const income = await incomeService.create(ids.houseId, ids.memberId, data);
      return res.status(201).json(income);
    } catch (error: any) {
      return res.status(400).json({ error: error.message });
    }
  }

  async list(req: Request, res: Response) {
    const ids = auth(req, res);
    if (!ids) return;
    try {
      const { month, mine, scope, kind } = req.query;
      // mine=true continua valendo como scope=mine.
      const parsedScope = incomeScope
        .optional()
        .parse(mine === "true" ? "mine" : scope || undefined);
      const parsedKind = incomeKind.optional().parse(kind || undefined);
      const incomes = await incomeService.list(
        ids.houseId,
        ids.memberId,
        typeof month === "string" ? month : undefined,
        parsedScope,
        parsedKind,
      );
      return res.status(200).json(incomes);
    } catch (error: any) {
      const code = error?.name === "ZodError" ? 400 : 500;
      return res.status(code).json({ error: error.message });
    }
  }

  async getById(req: Request<{ id: string }>, res: Response) {
    const ids = auth(req, res);
    if (!ids) return;
    try {
      const income = await incomeService.getById(ids.houseId, req.params.id);
      return res.status(200).json(income);
    } catch (error: any) {
      return res.status(404).json({ error: error.message });
    }
  }

  async update(req: Request<{ id: string }>, res: Response) {
    const ids = auth(req, res);
    if (!ids) return;
    try {
      const data = updateIncomeSchema.parse(req.body);
      const updated = await incomeService.update(
        ids.houseId,
        ids.memberId,
        req.params.id,
        data,
      );
      return res.status(200).json(updated);
    } catch (error: any) {
      return res.status(status(error)).json({ error: error.message });
    }
  }

  async toggle(req: Request<{ id: string }>, res: Response) {
    const ids = auth(req, res);
    if (!ids) return;
    try {
      const updated = await incomeService.toggleReceived(
        ids.houseId,
        ids.memberId,
        req.params.id,
      );
      return res.status(200).json(updated);
    } catch (error: any) {
      return res.status(status(error)).json({ error: error.message });
    }
  }

  async copy(req: Request, res: Response) {
    const ids = auth(req, res);
    if (!ids) return;
    try {
      const { fromMonth, toMonth } = copyIncomesSchema.parse(req.body);
      const result = await incomeService.copyMonth(
        ids.houseId,
        ids.memberId,
        fromMonth,
        toMonth,
      );
      return res.status(201).json(result);
    } catch (error: any) {
      return res.status(400).json({ error: error.message });
    }
  }

  async delete(req: Request<{ id: string }>, res: Response) {
    const ids = auth(req, res);
    if (!ids) return;
    try {
      const result = await incomeService.delete(
        ids.houseId,
        ids.memberId,
        req.params.id,
      );
      return res.status(200).json(result);
    } catch (error: any) {
      return res.status(status(error)).json({ error: error.message });
    }
  }
}
