-- Índices para as listas por casa e mês (Home, Agenda, rateio).

-- CreateIndex
CREATE INDEX "Member_houseId_idx" ON "Member"("houseId");

-- CreateIndex
CREATE INDEX "Expense_houseId_billingMonth_idx" ON "Expense"("houseId", "billingMonth");

-- CreateIndex
CREATE INDEX "Debt_houseId_targetMonth_idx" ON "Debt"("houseId", "targetMonth");

-- CreateIndex
CREATE INDEX "SupplyChecklist_houseId_billingMonth_idx" ON "SupplyChecklist"("houseId", "billingMonth");
