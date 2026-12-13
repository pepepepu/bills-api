import { Router } from "express";
import { ReceivableController } from "../controllers/ReceivableController.js";
import { ensureAuthenticated } from "../middlewares/auth.middleware.js";

const receivableRoutes = Router();
const receivableController = new ReceivableController();

receivableRoutes.use(ensureAuthenticated);

receivableRoutes.get("/", (req, res) => receivableController.list(req, res));
receivableRoutes.get("/:id", (req, res) =>
  receivableController.getById(req, res),
);
receivableRoutes.post("/", (req, res) => receivableController.create(req, res));
receivableRoutes.put("/:id", (req, res) =>
  receivableController.update(req, res),
);
receivableRoutes.patch("/:id/installments/:installmentId/toggle", (req, res) =>
  receivableController.toggleInstallment(req, res),
);
receivableRoutes.patch("/:id/pay", (req, res) =>
  receivableController.payAll(req, res),
);
receivableRoutes.delete("/:id", (req, res) =>
  receivableController.delete(req, res),
);

export { receivableRoutes };
