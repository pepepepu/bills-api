import { Router } from "express";
import { ExpenseController } from "../controllers/ExpenseController.js";
import { ensureAuthenticated } from "../middlewares/auth.middleware.js";

const expenseRoutes = Router();
const expenseController = new ExpenseController();

expenseRoutes.use(ensureAuthenticated);

expenseRoutes.post("/", (req, res) => expenseController.create(req, res));
expenseRoutes.get("/", (req, res) => expenseController.list(req, res));
expenseRoutes.get("/:id", (req, res) => expenseController.getById(req, res));
expenseRoutes.put("/:id", (req, res) => expenseController.update(req, res));
expenseRoutes.delete("/:id", (req, res) => expenseController.delete(req, res));

export { expenseRoutes };
