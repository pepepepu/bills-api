import { Request, Response } from "express";
import { sendError } from "../utils/sendError.js";
import { SupplyService } from "../services/SupplyService.js";
import {
  SUPPLY_CATEGORIES,
  createSupplySchema,
  toggleSupplySchema,
  updateSupplySchema,
} from "../schemas/supply.schema.js";

const supplyService = new SupplyService();

export class SupplyController {
  /** Opções do select de categoria. */
  categories(_req: Request, res: Response) {
    return res.status(200).json(SUPPLY_CATEGORIES);
  }

  async create(req: Request, res: Response) {
    try {
      const houseId = req.user?.houseId;
      const memberId = req.user?.sub;
      if (!houseId || !memberId) {
        return res
          .status(401)
          .json({ error: "Identificador da casa ausente." });
      }

      const parsedBody = createSupplySchema.parse(req.body);
      const item = await supplyService.create(houseId, memberId, parsedBody);
      return res.status(201).json(item);
    } catch (error: any) {
      return sendError(res, error, 400);
    }
  }

  async list(req: Request, res: Response) {
    try {
      const houseId = req.user?.houseId;
      const memberId = req.user?.sub;
      if (!houseId || !memberId) {
        return res
          .status(401)
          .json({ error: "Identificador da casa ausente." });
      }

      const { month } = req.query;
      const items = await supplyService.list(
        houseId,
        memberId,
        typeof month === "string" ? month : undefined,
      );

      return res.status(200).json(items);
    } catch (error: any) {
      return sendError(res, error, 500);
    }
  }

  async getById(req: Request<{ id: string }>, res: Response) {
    try {
      const houseId = req.user?.houseId;
      const memberId = req.user?.sub;
      if (!houseId || !memberId) {
        return res
          .status(401)
          .json({ error: "Identificador da casa ausente." });
      }

      const { id } = req.params;
      const item = await supplyService.getById(houseId, memberId, id);
      return res.status(200).json(item);
    } catch (error: any) {
      return sendError(res, error, 404);
    }
  }

  async update(req: Request<{ id: string }>, res: Response) {
    try {
      const houseId = req.user?.houseId;
      const memberId = req.user?.sub;
      if (!houseId || !memberId) {
        return res
          .status(401)
          .json({ error: "Identificador da casa ausente." });
      }

      const { id } = req.params;
      const parsedBody = updateSupplySchema.parse(req.body);
      const updated = await supplyService.update(
        houseId,
        memberId,
        id,
        parsedBody,
      );
      return res.status(200).json(updated);
    } catch (error: any) {
      return sendError(res, error, 400);
    }
  }

  async togglePurchased(req: Request<{ id: string }>, res: Response) {
    try {
      const houseId = req.user?.houseId;
      const memberId = req.user?.sub;
      if (!houseId || !memberId) {
        return res
          .status(401)
          .json({ error: "Identificador da casa ausente." });
      }

      const { id } = req.params;
      const { actualCost } = toggleSupplySchema.parse(req.body ?? {});
      const updated = await supplyService.togglePurchased(
        houseId,
        memberId,
        id,
        actualCost ?? undefined,
      );
      return res.status(200).json(updated);
    } catch (error: any) {
      return sendError(res, error, 400);
    }
  }

  async delete(req: Request<{ id: string }>, res: Response) {
    try {
      const houseId = req.user?.houseId;
      const memberId = req.user?.sub;
      if (!houseId || !memberId) {
        return res
          .status(401)
          .json({ error: "Identificador da casa ausente." });
      }

      const { id } = req.params;
      const result = await supplyService.delete(houseId, memberId, id);
      return res.status(200).json(result);
    } catch (error: any) {
      return sendError(res, error, 400);
    }
  }
}
