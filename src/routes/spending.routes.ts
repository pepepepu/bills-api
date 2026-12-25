import { Router } from "express";
import { SpendingController } from "../controllers/SpendingController.js";
import { ensureAuthenticated } from "../middlewares/auth.middleware.js";

const spendingRoutes = Router();
const spendingController = new SpendingController();

spendingRoutes.use(ensureAuthenticated);

spendingRoutes.get("/", (req, res) => spendingController.list(req, res));
spendingRoutes.post("/", (req, res) => spendingController.create(req, res));
spendingRoutes.get("/categories", (req, res) =>
  spendingController.categories(req, res),
);
spendingRoutes.get("/legacy-pending", (req, res) =>
  spendingController.listPending(req, res),
);
spendingRoutes.post("/legacy-pending/:id/convert", (req, res) =>
  spendingController.convert(req, res),
);
spendingRoutes.get("/:id", (req, res) => spendingController.getById(req, res));
spendingRoutes.put("/:id", (req, res) => spendingController.update(req, res));
spendingRoutes.delete("/:id", (req, res) =>
  spendingController.delete(req, res),
);

export { spendingRoutes };
