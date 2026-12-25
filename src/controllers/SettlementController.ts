import { Request, Response } from "express";
import { sendError } from "../utils/sendError.js";
import { monthKey } from "../schemas/month.schema.js";
import { SettlementService } from "../services/SettlementService.js";

const settlementService = new SettlementService();

export class SettlementController {
  async getReport(req: Request, res: Response) {
    try {
      const houseId = req.user?.houseId;
      const memberId = req.user?.sub;
      if (!houseId || !memberId) {
        return res
          .status(401)
          .json({ error: "Identificador da casa ausente." });
      }

      const month = monthKey.safeParse(req.query.month);
      if (!month.success) {
        return res
          .status(400)
          .json({ error: "O parâmetro month (AAAA-MM) é obrigatório." });
      }

      const report = await settlementService.getMonthlyReport(
        houseId,
        memberId,
        month.data,
      );
      return res.status(200).json(report);
    } catch (error: any) {
      return sendError(res, error, 500);
    }
  }
}
