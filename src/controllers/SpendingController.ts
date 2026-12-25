import { Request, Response } from "express";
import {
  SPENDING_CATEGORIES,
  convertSpendingSchema,
  createSpendingSchema,
  spendingQuerySchema,
  updateSpendingSchema,
} from "../schemas/spending.schema.js";
import { SpendingService } from "../services/SpendingService.js";
import { HttpError } from "../utils/httpError.js";
import { sendError } from "../utils/sendError.js";

const spendingService = new SpendingService();

type ItemRequest = Request<{ id: string }>;

function identify(user: Request["user"]) {
  if (!user?.houseId || !user.sub) {
    throw new HttpError(401, "Identificador da casa ausente.");
  }
  return { houseId: user.houseId, memberId: user.sub };
}

export class SpendingController {
  categories(_req: Request, res: Response) {
    return res.status(200).json(SPENDING_CATEGORIES);
  }

  async list(req: Request, res: Response) {
    try {
      const { houseId, memberId } = identify(req.user);
      const query = spendingQuerySchema.parse(req.query);
      return res
        .status(200)
        .json(await spendingService.list(houseId, memberId, query));
    } catch (error) {
      return sendError(res, error, 500);
    }
  }

  async listPending(req: Request, res: Response) {
    try {
      const { houseId, memberId } = identify(req.user);
      return res
        .status(200)
        .json(await spendingService.listPending(houseId, memberId));
    } catch (error) {
      return sendError(res, error, 500);
    }
  }

  async getById(req: ItemRequest, res: Response) {
    try {
      const { houseId, memberId } = identify(req.user);
      return res
        .status(200)
        .json(await spendingService.getById(houseId, memberId, req.params.id));
    } catch (error) {
      return sendError(res, error);
    }
  }

  async create(req: Request, res: Response) {
    try {
      const { houseId, memberId } = identify(req.user);
      const data = createSpendingSchema.parse(req.body);
      return res
        .status(201)
        .json(await spendingService.create(houseId, memberId, data));
    } catch (error) {
      return sendError(res, error);
    }
  }

  async update(req: ItemRequest, res: Response) {
    try {
      const { houseId, memberId } = identify(req.user);
      const data = updateSpendingSchema.parse(req.body);
      return res
        .status(200)
        .json(
          await spendingService.update(houseId, memberId, req.params.id, data),
        );
    } catch (error) {
      return sendError(res, error);
    }
  }

  async convert(req: ItemRequest, res: Response) {
    try {
      const { houseId, memberId } = identify(req.user);
      const data = convertSpendingSchema.parse(req.body);
      return res
        .status(200)
        .json(
          await spendingService.convert(houseId, memberId, req.params.id, data),
        );
    } catch (error) {
      return sendError(res, error);
    }
  }

  async delete(req: ItemRequest, res: Response) {
    try {
      const { houseId, memberId } = identify(req.user);
      return res
        .status(200)
        .json(await spendingService.delete(houseId, memberId, req.params.id));
    } catch (error) {
      return sendError(res, error);
    }
  }
}
