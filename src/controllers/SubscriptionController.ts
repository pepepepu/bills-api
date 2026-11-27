import { Request, Response } from "express";
import { SubscriptionService } from "../services/SubscriptionService.js";
import {
  createSubscriptionSchema,
  toggleSubscriptionSchema,
  updateSubscriptionSchema,
} from "../schemas/subscription.schema.js";

const subscriptionService = new SubscriptionService();

const auth = (req: Request, res: Response) => {
  const houseId = req.user?.houseId;
  const memberId = req.user?.sub;
  if (!houseId || !memberId) {
    res.status(401).json({ error: "Identificador da casa ausente." });
    return null;
  }
  return { houseId, memberId };
};

const isMonth = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d{2}$/.test(v);

export class SubscriptionController {
  async create(req: Request, res: Response) {
    try {
      const user = auth(req, res);
      if (!user) return;
      const parsedBody = createSubscriptionSchema.parse(req.body);
      const subscription = await subscriptionService.create(
        user.houseId,
        user.memberId,
        parsedBody,
      );
      return res.status(201).json(subscription);
    } catch (error: any) {
      return res.status(400).json({ error: error.message });
    }
  }

  async list(req: Request, res: Response) {
    try {
      const user = auth(req, res);
      if (!user) return;
      const { month } = req.query;
      const items = await subscriptionService.list(
        user.houseId,
        user.memberId,
        isMonth(month) ? month : undefined,
      );
      return res.status(200).json(items);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  async getById(req: Request<{ id: string }>, res: Response) {
    try {
      const user = auth(req, res);
      if (!user) return;
      const subscription = await subscriptionService.getById(
        user.houseId,
        user.memberId,
        req.params.id,
      );
      return res.status(200).json(subscription);
    } catch (error: any) {
      return res.status(404).json({ error: error.message });
    }
  }

  async update(req: Request<{ id: string }>, res: Response) {
    try {
      const user = auth(req, res);
      if (!user) return;
      const parsedBody = updateSubscriptionSchema.parse(req.body);
      const updated = await subscriptionService.update(
        user.houseId,
        user.memberId,
        req.params.id,
        parsedBody,
      );
      return res.status(200).json(updated);
    } catch (error: any) {
      return res.status(400).json({ error: error.message });
    }
  }

  async toggle(req: Request<{ id: string }>, res: Response) {
    try {
      const user = auth(req, res);
      if (!user) return;
      const { month } = toggleSubscriptionSchema.parse(req.body);
      const result = await subscriptionService.togglePaid(
        user.houseId,
        user.memberId,
        req.params.id,
        month,
      );
      return res.status(200).json(result);
    } catch (error: any) {
      return res.status(400).json({ error: error.message });
    }
  }

  async delete(req: Request<{ id: string }>, res: Response) {
    try {
      const user = auth(req, res);
      if (!user) return;
      const { month } = req.query;
      const result = await subscriptionService.delete(
        user.houseId,
        user.memberId,
        req.params.id,
        isMonth(month) ? month : undefined,
      );
      return res.status(200).json(result);
    } catch (error: any) {
      return res.status(400).json({ error: error.message });
    }
  }
}
