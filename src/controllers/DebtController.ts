import { Request, Response } from "express";
import { DebtService } from "../services/DebtService.js";
import {
  createDebtSchema,
  updateDebtSchema,
  postponeDebtSchema,
  rolloverDebtSchema,
} from "../schemas/debt.schema.js";

const debtService = new DebtService();

export class DebtController {
  async create(req: Request, res: Response) {
    try {
      const houseId = req.user?.houseId;
      if (!houseId) {
        return res
          .status(401)
          .json({ error: "Identificador da casa ausente." });
      }

      const parsedBody = createDebtSchema.parse(req.body);
      const debt = await debtService.create(houseId, parsedBody);
      return res.status(201).json(debt);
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

      const { month, type } = req.query;
      const debts = await debtService.list(
        houseId,
        typeof month === "string" ? month : undefined,
        typeof type === "string" ? type : undefined,
      );

      return res.status(200).json(debts);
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
      const debt = await debtService.getById(houseId, id);
      return res.status(200).json(debt);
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
      const parsedBody = updateDebtSchema.parse(req.body);
      const updated = await debtService.update(houseId, id, parsedBody);
      return res.status(200).json(updated);
    } catch (error: any) {
      return res.status(400).json({ error: error.message });
    }
  }

  async postpone(req: Request<{ id: string }>, res: Response) {
    try {
      const houseId = req.user?.houseId;
      if (!houseId) {
        return res
          .status(401)
          .json({ error: "Identificador da casa ausente." });
      }

      const { id } = req.params;
      const { newDueDate } = postponeDebtSchema.parse(req.body);
      const result = await debtService.postpone(houseId, id, newDueDate);
      return res.status(200).json(result);
    } catch (error: any) {
      return res.status(400).json({ error: error.message });
    }
  }

  async rollover(req: Request<{ id: string }>, res: Response) {
    try {
      const houseId = req.user?.houseId;
      if (!houseId) {
        return res
          .status(401)
          .json({ error: "Identificador da casa ausente." });
      }

      const { id } = req.params;
      const { nextMonth } = rolloverDebtSchema.parse(req.body);
      const result = await debtService.rollover(houseId, id, nextMonth);
      return res.status(200).json(result);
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
      const result = await debtService.delete(houseId, id);
      return res.status(200).json(result);
    } catch (error: any) {
      return res.status(400).json({ error: error.message });
    }
  }
}
