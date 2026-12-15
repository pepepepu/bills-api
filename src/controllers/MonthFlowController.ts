import { Request, Response } from "express";
import { sendError } from "../utils/sendError.js";
import { MonthFlowService } from "../services/MonthFlowService.js";
import { monthFlowQuerySchema } from "../schemas/monthFlow.schema.js";

const monthFlowService = new MonthFlowService();

export class MonthFlowController {
  async list(req: Request, res: Response) {
    const houseId = req.user?.houseId;
    const memberId = req.user?.sub;
    if (!houseId || !memberId) {
      return res.status(401).json({ error: "Sessão inválida." });
    }
    try {
      const { months } = monthFlowQuerySchema.parse(req.query);
      const flows = await monthFlowService.list(houseId, memberId, months);
      return res.status(200).json(flows);
    } catch (error: any) {
      const code = error?.name === "ZodError" ? 400 : 500;
      return sendError(res, error, code);
    }
  }
}
