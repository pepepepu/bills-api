import { Router } from "express";
import { MonthFlowController } from "../controllers/MonthFlowController.js";
import { ensureAuthenticated } from "../middlewares/auth.middleware.js";

const monthFlowRoutes = Router();
const monthFlowController = new MonthFlowController();

monthFlowRoutes.use(ensureAuthenticated);

monthFlowRoutes.get("/", (req, res) => monthFlowController.list(req, res));

export { monthFlowRoutes };
