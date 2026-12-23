-- AlterTable
ALTER TABLE "SupplyChecklist" ADD COLUMN     "creditCardId" TEXT;

-- CreateIndex
CREATE INDEX "SupplyChecklist_creditCardId_idx" ON "SupplyChecklist"("creditCardId");

-- AddForeignKey
ALTER TABLE "SupplyChecklist" ADD CONSTRAINT "SupplyChecklist_creditCardId_fkey" FOREIGN KEY ("creditCardId") REFERENCES "CreditCard"("id") ON DELETE SET NULL ON UPDATE CASCADE;

