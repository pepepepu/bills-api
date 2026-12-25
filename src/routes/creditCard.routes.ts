import { Router } from "express";
import { CreditCardController } from "../controllers/CreditCardController.js";
import { ensureAuthenticated } from "../middlewares/auth.middleware.js";

const creditCardRoutes = Router();
const creditCardController = new CreditCardController();

creditCardRoutes.use(ensureAuthenticated);

creditCardRoutes.get("/", (req, res) => creditCardController.list(req, res));
creditCardRoutes.get("/summary", (req, res) =>
  creditCardController.summary(req, res),
);
creditCardRoutes.get("/:id", (req, res) =>
  creditCardController.getById(req, res),
);
creditCardRoutes.post("/", (req, res) => creditCardController.create(req, res));
creditCardRoutes.put("/:id", (req, res) =>
  creditCardController.update(req, res),
);
creditCardRoutes.patch("/:id", (req, res) =>
  creditCardController.update(req, res),
);
creditCardRoutes.delete("/:id", (req, res) =>
  creditCardController.delete(req, res),
);
creditCardRoutes.get("/:id/invoices/:month/statement", (req, res) =>
  creditCardController.statement(req, res),
);
creditCardRoutes.post("/:id/archive", (req, res) =>
  creditCardController.archive(req, res),
);
creditCardRoutes.post("/:id/unarchive", (req, res) =>
  creditCardController.unarchive(req, res),
);
creditCardRoutes.post("/:id/payments", (req, res) =>
  creditCardController.addPayment(req, res),
);
creditCardRoutes.patch("/:id/payments/:paymentId", (req, res) =>
  creditCardController.updatePayment(req, res),
);
creditCardRoutes.delete("/:id/payments/:paymentId", (req, res) =>
  creditCardController.deletePayment(req, res),
);

export { creditCardRoutes };
