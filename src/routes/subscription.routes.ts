import { Router } from "express";
import { SubscriptionController } from "../controllers/SubscriptionController.js";
import { ensureAuthenticated } from "../middlewares/auth.middleware.js";

const subscriptionRoutes = Router();
const subscriptionController = new SubscriptionController();

subscriptionRoutes.use(ensureAuthenticated);

subscriptionRoutes.post("/", (req, res) => subscriptionController.create(req, res));
subscriptionRoutes.get("/", (req, res) => subscriptionController.list(req, res));
subscriptionRoutes.get("/:id", (req, res) =>
  subscriptionController.getById(req, res),
);
subscriptionRoutes.put("/:id", (req, res) =>
  subscriptionController.update(req, res),
);
subscriptionRoutes.patch("/:id/toggle", (req, res) =>
  subscriptionController.toggle(req, res),
);
subscriptionRoutes.delete("/:id", (req, res) =>
  subscriptionController.delete(req, res),
);

export { subscriptionRoutes };
