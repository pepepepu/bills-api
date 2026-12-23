-- AlterTable
ALTER TABLE "SupplyChecklist" ADD COLUMN     "isShared" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "ownerMemberId" TEXT;

-- CreateIndex
CREATE INDEX "SupplyChecklist_ownerMemberId_idx" ON "SupplyChecklist"("ownerMemberId");

-- AddForeignKey
ALTER TABLE "SupplyChecklist" ADD CONSTRAINT "SupplyChecklist_ownerMemberId_fkey" FOREIGN KEY ("ownerMemberId") REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE;

