import { Request, Response } from "express";
import { sendError } from "../utils/sendError.js";
import { MemberService } from "../services/MemberService.js";
import {
  registerMemberSchema,
  loginSchema,
  updateMeSchema,
} from "../schemas/member.schema.js";

const memberService = new MemberService();

export class MemberController {
  async register(req: Request, res: Response) {
    try {
      const parsedBody = registerMemberSchema.parse(req.body);
      const result = await memberService.register(parsedBody);
      return res.status(201).json(result);
    } catch (error: any) {
      return sendError(res, error, 400);
    }
  }

  async login(req: Request, res: Response) {
    try {
      const parsedBody = loginSchema.parse(req.body);
      const result = await memberService.login(parsedBody);
      return res.status(200).json(result);
    } catch (error: any) {
      return sendError(res, error, 401);
    }
  }

  async list(req: Request, res: Response) {
    try {
      const houseId = req.user?.houseId;
      const memberId = req.user?.sub;

      if (!houseId || !memberId) {
        return res
          .status(400)
          .json({ error: "Identificador da casa ausente no token." });
      }

      const members = await memberService.listByHouse(houseId, memberId);
      return res.status(200).json(members);
    } catch (error: any) {
      return sendError(res, error, 500);
    }
  }

  async me(req: Request, res: Response) {
    return res.status(200).json({ user: req.user });
  }

  async updateMe(req: Request, res: Response) {
    try {
      const memberId = req.user?.sub;
      if (!memberId) {
        return res.status(401).json({ error: "Sessão inválida." });
      }
      const data = updateMeSchema.parse(req.body);
      const member = await memberService.updateMe(memberId, data);
      return res.status(200).json(member);
    } catch (error: any) {
      return sendError(res, error, 400);
    }
  }
}
