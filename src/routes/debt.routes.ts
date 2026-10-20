import { Router } from "express";
import { DebtController } from "../controllers/DebtController.js";
import { ensureAuthenticated } from "../middlewares/auth.middleware.js";

const debtRoutes = Router();
const debtController = new DebtController();

debtRoutes.use(ensureAuthenticated);

debtRoutes.post("/", (req, res) => debtController.create(req, res));
debtRoutes.get("/", (req, res) => debtController.list(req, res));
debtRoutes.get("/:id", (req, res) => debtController.getById(req, res));
debtRoutes.put("/:id", (req, res) => debtController.update(req, res));
debtRoutes.patch("/:id/postpone", (req, res) =>
  debtController.postpone(req, res),
);
debtRoutes.patch("/:id/rollover", (req, res) =>
  debtController.rollover(req, res),
);
debtRoutes.delete("/:id", (req, res) => debtController.delete(req, res));

export { debtRoutes };
