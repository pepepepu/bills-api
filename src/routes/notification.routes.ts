import { Router } from "express";
import { NotificationController } from "../controllers/NotificationController.js";
import { ensureAuthenticated } from "../middlewares/auth.middleware.js";

const notificationRoutes = Router();
const notificationController = new NotificationController();

notificationRoutes.post("/run", (req, res) =>
  notificationController.run(req, res),
);
notificationRoutes.post("/test", ensureAuthenticated, (req, res) =>
  notificationController.test(req, res),
);

export { notificationRoutes };
