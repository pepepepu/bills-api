import { Request, Response } from "express";
import { ReceivableService } from "../services/ReceivableService.js";
import {
  createReceivableSchema,
  receivableKind,
  receivableStatus,
  updateReceivableSchema,
} from "../schemas/receivable.schema.js";

const receivableService = new ReceivableService();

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
  /não encontrada/i.test(error?.message ?? "") ? 404 : 400;

export class ReceivableController {
  async list(req: Request, res: Response) {
    const ids = auth(req, res);
    if (!ids) return;
    try {
      const kind = receivableKind.optional().parse(req.query.kind || undefined);
      const st = receivableStatus.optional().parse(req.query.status || undefined);
      const items = await receivableService.list(
        ids.houseId,
        ids.memberId,
        kind,
        st,
      );
      return res.status(200).json(items);
    } catch (error: any) {
      return res.status(status(error)).json({ error: error.message });
    }
  }

  async getById(req: Request<{ id: string }>, res: Response) {
    const ids = auth(req, res);
    if (!ids) return;
    try {
      const item = await receivableService.getById(
        ids.houseId,
        ids.memberId,
        req.params.id,
      );
      return res.status(200).json(item);
    } catch (error: any) {
      return res.status(status(error)).json({ error: error.message });
    }
  }

  async create(req: Request, res: Response) {
    const ids = auth(req, res);
    if (!ids) return;
    try {
      const data = createReceivableSchema.parse(req.body);
      const item = await receivableService.create(ids.houseId, ids.memberId, data);
      return res.status(201).json(item);
    } catch (error: any) {
      return res.status(400).json({ error: error.message });
    }
  }

  async update(req: Request<{ id: string }>, res: Response) {
    const ids = auth(req, res);
    if (!ids) return;
    try {
      const data = updateReceivableSchema.parse(req.body);
      const item = await receivableService.update(
        ids.houseId,
        ids.memberId,
        req.params.id,
        data,
      );
      return res.status(200).json(item);
    } catch (error: any) {
      return res.status(status(error)).json({ error: error.message });
    }
  }

  async toggleInstallment(
    req: Request<{ id: string; installmentId: string }>,
    res: Response,
  ) {
    const ids = auth(req, res);
    if (!ids) return;
    try {
      const item = await receivableService.toggleInstallment(
        ids.houseId,
        ids.memberId,
        req.params.id,
        req.params.installmentId,
      );
      return res.status(200).json(item);
    } catch (error: any) {
      return res.status(status(error)).json({ error: error.message });
    }
  }

  async payAll(req: Request<{ id: string }>, res: Response) {
    const ids = auth(req, res);
    if (!ids) return;
    try {
      const item = await receivableService.payAll(
        ids.houseId,
        ids.memberId,
        req.params.id,
      );
      return res.status(200).json(item);
    } catch (error: any) {
      return res.status(status(error)).json({ error: error.message });
    }
  }

  async delete(req: Request<{ id: string }>, res: Response) {
    const ids = auth(req, res);
    if (!ids) return;
    try {
      const result = await receivableService.delete(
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
