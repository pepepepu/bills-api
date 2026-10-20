import { Router } from "express";
import { SettlementController } from "../controllers/SettlementController.js";
import { ensureAuthenticated } from "../middlewares/auth.middleware.js";

const settlementRoutes = Router();
const settlementController = new SettlementController();

settlementRoutes.use(ensureAuthenticated);

settlementRoutes.get("/", (req, res) =>
  settlementController.getReport(req, res),
);

export { settlementRoutes };
