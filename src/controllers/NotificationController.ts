import { Request, Response } from "express";
import { sendError } from "../utils/sendError.js";
import { env } from "../config/env.js";
import { NotificationService } from "../services/NotificationService.js";

const notificationService = new NotificationService();

export class NotificationController {
  /** Chamado pelo agendador diário. Protegido pelo header x-cron-secret. */
  async run(req: Request, res: Response) {
    if (!env.CRON_SECRET || req.headers["x-cron-secret"] !== env.CRON_SECRET) {
      return res.status(401).json({ error: "Não autorizado." });
    }
    try {
      const result = await notificationService.runDueReminders();
      return res.status(200).json(result);
    } catch (error: any) {
      return sendError(res, error, 500);
    }
  }

  async test(req: Request, res: Response) {
    try {
      const memberId = req.user?.sub;
      if (!memberId) return res.status(401).json({ error: "Sessão inválida." });
      const result = await notificationService.sendTest(memberId);
      return res.status(200).json(result);
    } catch (error: any) {
      return sendError(res, error, 400);
    }
  }
}
