import { Router } from "express";
import { IncomeController } from "../controllers/IncomeController.js";
import { ensureAuthenticated } from "../middlewares/auth.middleware.js";

const incomeRoutes = Router();
const incomeController = new IncomeController();

incomeRoutes.use(ensureAuthenticated);

incomeRoutes.post("/", (req, res) => incomeController.create(req, res));
incomeRoutes.post("/copy", (req, res) => incomeController.copy(req, res));
incomeRoutes.get("/", (req, res) => incomeController.list(req, res));
incomeRoutes.get("/:id", (req, res) => incomeController.getById(req, res));
incomeRoutes.put("/:id", (req, res) => incomeController.update(req, res));
incomeRoutes.patch("/:id/toggle", (req, res) =>
  incomeController.toggle(req, res),
);
incomeRoutes.delete("/:id", (req, res) => incomeController.delete(req, res));

export { incomeRoutes };
