import { Request, Response } from "express";
import { sendError } from "../utils/sendError.js";
import { SettlementService } from "../services/SettlementService.js";

const settlementService = new SettlementService();

export class SettlementController {
  async getReport(req: Request, res: Response) {
    try {
      const houseId = req.user?.houseId;
      if (!houseId) {
        return res
          .status(401)
          .json({ error: "Identificador da casa ausente." });
      }

      const { month } = req.query;
      if (!month || typeof month !== "string") {
        return res
          .status(400)
          .json({ error: "O parâmetro month (AAAA-MM) é obrigatório." });
      }

      const report = await settlementService.getMonthlyReport(houseId, month);
      return res.status(200).json(report);
    } catch (error: any) {
      return sendError(res, error, 500);
    }
  }
}
