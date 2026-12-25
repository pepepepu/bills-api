import { Router } from "express";
import { memberRoutes } from "./member.routes.js";
import { expenseRoutes } from "./expense.routes.js";
import { debtRoutes } from "./debt.routes.js";
import { supplyRoutes } from "./supply.routes.js";
import { spendingRoutes } from "./spending.routes.js";
import { settlementRoutes } from "./settlement.routes.js";
import { incomeRoutes } from "./income.routes.js";
import { subscriptionRoutes } from "./subscription.routes.js";
import { notificationRoutes } from "./notification.routes.js";
import { receivableRoutes } from "./receivable.routes.js";
import { creditCardRoutes } from "./creditCard.routes.js";
import { monthFlowRoutes } from "./monthFlow.routes.js";

const router = Router();

router.use("/members", memberRoutes);
router.use("/expenses", expenseRoutes);
router.use("/debts", debtRoutes);
router.use("/supplies", supplyRoutes);
router.use("/spendings", spendingRoutes);
router.use("/settlement", settlementRoutes);
router.use("/settlements", settlementRoutes);
router.use("/incomes", incomeRoutes);
router.use("/subscriptions", subscriptionRoutes);
router.use("/notifications", notificationRoutes);
router.use("/receivables", receivableRoutes);
router.use("/credit-cards", creditCardRoutes);
router.use("/month-flow", monthFlowRoutes);

export { router };
