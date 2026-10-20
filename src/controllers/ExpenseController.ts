import { Request, Response } from "express";
import { ExpenseService } from "../services/ExpenseService.js";
import {
  createExpenseSchema,
  updateExpenseSchema,
} from "../schemas/expense.schema.js";

const expenseService = new ExpenseService();

export class ExpenseController {
  async create(req: Request, res: Response) {
    try {
      const houseId = req.user?.houseId;
      if (!houseId) {
        return res
          .status(401)
          .json({ error: "Identificador da casa ausente." });
      }

      const parsedBody = createExpenseSchema.parse(req.body);
      const expense = await expenseService.create(houseId, parsedBody);
      return res.status(201).json(expense);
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

      const { month, frequency } = req.query;
      const expenses = await expenseService.list(
        houseId,
        typeof month === "string" ? month : undefined,
        typeof frequency === "string" ? frequency : undefined,
      );

      return res.status(200).json(expenses);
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
      const expense = await expenseService.getById(houseId, id);
      return res.status(200).json(expense);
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
      const parsedBody = updateExpenseSchema.parse(req.body);
      const updated = await expenseService.update(houseId, id, parsedBody);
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
      const result = await expenseService.delete(houseId, id);
      return res.status(200).json(result);
    } catch (error: any) {
      return res.status(400).json({ error: error.message });
    }
  }
}
