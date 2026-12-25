import { Request, Response } from "express";
import { sendError } from "../utils/sendError.js";
import { CreditCardService } from "../services/CreditCardService.js";
import {
  createCreditCardPaymentSchema,
  createCreditCardSchema,
  updateCreditCardPaymentSchema,
  updateCreditCardSchema,
} from "../schemas/creditCard.schema.js";
import { monthKey } from "../schemas/month.schema.js";
import { toMonthKey } from "../utils/month.js";

const creditCardService = new CreditCardService();

const auth = (req: Request, res: Response) => {
  const houseId = req.user?.houseId;
  const memberId = req.user?.sub;
  if (!houseId || !memberId) {
    res.status(401).json({ error: "Identificador da casa ausente." });
    return null;
  }
  return { houseId, memberId };
};

const resolveMonth = (query: Request["query"]) => {
  const { month, year } = query;
  if (month === undefined && year === undefined) {
    return undefined;
  }
  if (typeof month === "string" && /^\d{4}-\d{2}$/.test(month)) {
    return month;
  }
  const m = Number(month);
  const y = Number(year);
  if (
    Number.isInteger(m) &&
    m >= 1 &&
    m <= 12 &&
    Number.isInteger(y) &&
    y >= 2000 &&
    y <= 2100
  ) {
    return toMonthKey(y, m);
  }
  throw new Error("Mês inválido. Use month=1..12&year=AAAA ou month=AAAA-MM.");
};

const notFound = (error: unknown) =>
  error instanceof Error && /não encontrad/i.test(error.message) ? 404 : 400;

export class CreditCardController {
  async list(req: Request, res: Response) {
    try {
      const user = auth(req, res);
      if (!user) return;
      const items = await creditCardService.list(
        user.houseId,
        user.memberId,
        resolveMonth(req.query),
        req.query.available === "true",
        req.query.archived === "true",
      );
      return res.status(200).json(items);
    } catch (error: unknown) {
      return sendError(res, error, 400);
    }
  }

  async summary(req: Request, res: Response) {
    try {
      const user = auth(req, res);
      if (!user) return;
      const result = await creditCardService.summary(
        user.houseId,
        user.memberId,
        resolveMonth(req.query),
      );
      return res.status(200).json(result);
    } catch (error: unknown) {
      return sendError(res, error, 400);
    }
  }

  async getById(req: Request<{ id: string }>, res: Response) {
    try {
      const user = auth(req, res);
      if (!user) return;
      const card = await creditCardService.getById(
        user.houseId,
        user.memberId,
        req.params.id,
        resolveMonth(req.query),
      );
      return res.status(200).json(card);
    } catch (error: unknown) {
      return sendError(res, error, notFound(error));
    }
  }

  async create(req: Request, res: Response) {
    try {
      const user = auth(req, res);
      if (!user) return;
      const parsedBody = createCreditCardSchema.parse(req.body);
      const card = await creditCardService.create(
        user.houseId,
        user.memberId,
        parsedBody,
        resolveMonth(req.query),
      );
      return res.status(201).json(card);
    } catch (error: unknown) {
      return sendError(res, error, 400);
    }
  }

  async update(req: Request<{ id: string }>, res: Response) {
    try {
      const user = auth(req, res);
      if (!user) return;
      const parsedBody = updateCreditCardSchema.parse(req.body);
      const card = await creditCardService.update(
        user.houseId,
        user.memberId,
        req.params.id,
        parsedBody,
        resolveMonth(req.query),
      );
      return res.status(200).json(card);
    } catch (error: unknown) {
      return sendError(res, error, notFound(error));
    }
  }

  async delete(req: Request<{ id: string }>, res: Response) {
    try {
      const user = auth(req, res);
      if (!user) return;
      const result = await creditCardService.delete(
        user.houseId,
        user.memberId,
        req.params.id,
      );
      return res.status(200).json(result);
    } catch (error: unknown) {
      return sendError(res, error, notFound(error));
    }
  }

  private async setArchived(
    req: Request<{ id: string }>,
    res: Response,
    isArchived: boolean,
  ) {
    try {
      const user = auth(req, res);
      if (!user) return;
      const card = await creditCardService.setArchived(
        user.houseId,
        user.memberId,
        req.params.id,
        isArchived,
        resolveMonth(req.query),
      );
      return res.status(200).json(card);
    } catch (error: unknown) {
      return sendError(res, error, notFound(error));
    }
  }

  archive(req: Request<{ id: string }>, res: Response) {
    return this.setArchived(req, res, true);
  }

  unarchive(req: Request<{ id: string }>, res: Response) {
    return this.setArchived(req, res, false);
  }

  async statement(req: Request<{ id: string; month: string }>, res: Response) {
    try {
      const user = auth(req, res);
      if (!user) return;
      const statement = await creditCardService.statement(
        user.houseId,
        user.memberId,
        req.params.id,
        monthKey.parse(req.params.month),
      );
      return res.status(200).json(statement);
    } catch (error: unknown) {
      return sendError(res, error, notFound(error));
    }
  }

  async addPayment(req: Request<{ id: string }>, res: Response) {
    try {
      const user = auth(req, res);
      if (!user) return;
      const parsedBody = createCreditCardPaymentSchema.parse(req.body);
      const result = await creditCardService.addPayment(
        user.houseId,
        user.memberId,
        req.params.id,
        parsedBody,
      );
      return res.status(result.repeated ? 200 : 201).json(result);
    } catch (error: unknown) {
      return sendError(res, error, notFound(error));
    }
  }

  async updatePayment(
    req: Request<{ id: string; paymentId: string }>,
    res: Response,
  ) {
    try {
      const user = auth(req, res);
      if (!user) return;
      const { excess } = updateCreditCardPaymentSchema.parse(req.body);
      const card = await creditCardService.updatePayment(
        user.houseId,
        user.memberId,
        req.params.id,
        req.params.paymentId,
        excess,
      );
      return res.status(200).json(card);
    } catch (error: unknown) {
      return sendError(res, error, notFound(error));
    }
  }

  async deletePayment(
    req: Request<{ id: string; paymentId: string }>,
    res: Response,
  ) {
    try {
      const user = auth(req, res);
      if (!user) return;
      const result = await creditCardService.deletePayment(
        user.houseId,
        user.memberId,
        req.params.id,
        req.params.paymentId,
      );
      return res.status(200).json(result);
    } catch (error: unknown) {
      return sendError(res, error, notFound(error));
    }
  }
}
