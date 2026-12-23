import { Router } from "express";
import { SupplyController } from "../controllers/SupplyController.js";
import { ensureAuthenticated } from "../middlewares/auth.middleware.js";

const supplyRoutes = Router();
const supplyController = new SupplyController();

supplyRoutes.use(ensureAuthenticated);

supplyRoutes.post("/", (req, res) => supplyController.create(req, res));
supplyRoutes.get("/", (req, res) => supplyController.list(req, res));
supplyRoutes.get("/categories", (req, res) =>
  supplyController.categories(req, res),
);
supplyRoutes.get("/:id", (req, res) => supplyController.getById(req, res));
supplyRoutes.put("/:id", (req, res) => supplyController.update(req, res));
supplyRoutes.patch("/:id/toggle", (req, res) =>
  supplyController.togglePurchased(req, res),
);
supplyRoutes.delete("/:id", (req, res) => supplyController.delete(req, res));

export { supplyRoutes };
