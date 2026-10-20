import { Request, Response } from "express";
import { SupplyService } from "../services/SupplyService.js";
import {
  createSupplySchema,
  updateSupplySchema,
} from "../schemas/supply.schema.js";

const supplyService = new SupplyService();

export class SupplyController {
  async create(req: Request, res: Response) {
    try {
      const houseId = req.user?.houseId;
      if (!houseId) {
        return res
          .status(401)
          .json({ error: "Identificador da casa ausente." });
      }

      const parsedBody = createSupplySchema.parse(req.body);
      const item = await supplyService.create(houseId, parsedBody);
      return res.status(201).json(item);
    } catch (error: any) {
      return res.status(400).json({ error: error.message });
    }
  }

  async list(req: Request, res: Response) {
    try {
      const houseId = req.user?.houseId;
      if (!houseId) {
        return res
          .status(401)
          .json({ error: "Identificador da casa ausente." });
      }

      const { month } = req.query;
      const items = await supplyService.list(
        houseId,
        typeof month === "string" ? month : undefined,
      );

      return res.status(200).json(items);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  async getById(req: Request<{ id: string }>, res: Response) {
    try {
      const houseId = req.user?.houseId;
      if (!houseId) {
        return res
          .status(401)
          .json({ error: "Identificador da casa ausente." });
      }

      const { id } = req.params;
      const item = await supplyService.getById(houseId, id);
      return res.status(200).json(item);
    } catch (error: any) {
      return res.status(404).json({ error: error.message });
    }
  }

  async update(req: Request<{ id: string }>, res: Response) {
    try {
      const houseId = req.user?.houseId;
      if (!houseId) {
        return res
          .status(401)
          .json({ error: "Identificador da casa ausente." });
      }

      const { id } = req.params;
      const parsedBody = updateSupplySchema.parse(req.body);
      const updated = await supplyService.update(houseId, id, parsedBody);
      return res.status(200).json(updated);
    } catch (error: any) {
      return res.status(400).json({ error: error.message });
    }
  }

  async togglePurchased(req: Request<{ id: string }>, res: Response) {
    try {
      const houseId = req.user?.houseId;
      if (!houseId) {
        return res
          .status(401)
          .json({ error: "Identificador da casa ausente." });
      }

      const { id } = req.params;
      const { actualCost } = req.body;
      const updated = await supplyService.togglePurchased(
        houseId,
        id,
        typeof actualCost === "number" ? actualCost : undefined,
      );
      return res.status(200).json(updated);
    } catch (error: any) {
      return res.status(400).json({ error: error.message });
    }
  }

  async delete(req: Request<{ id: string }>, res: Response) {
    try {
      const houseId = req.user?.houseId;
      if (!houseId) {
        return res
          .status(401)
          .json({ error: "Identificador da casa ausente." });
      }

      const { id } = req.params;
      const result = await supplyService.delete(houseId, id);
      return res.status(200).json(result);
    } catch (error: any) {
      return res.status(400).json({ error: error.message });
    }
  }
}
