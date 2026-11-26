import { Router } from "express";
import { MemberController } from "../controllers/MemberController.js";
import { ensureAuthenticated } from "../middlewares/auth.middleware.js";

const memberRoutes = Router();
const memberController = new MemberController();

memberRoutes.post("/register", (req, res) =>
  memberController.register(req, res),
);
memberRoutes.post("/login", (req, res) => memberController.login(req, res));
memberRoutes.get("/me", ensureAuthenticated, (req, res) =>
  memberController.me(req, res),
);
memberRoutes.put("/me", ensureAuthenticated, (req, res) =>
  memberController.updateMe(req, res),
);
memberRoutes.get("/", ensureAuthenticated, (req, res) =>
  memberController.list(req, res),
);

export { memberRoutes };
