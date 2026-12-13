-- AlterTable
ALTER TABLE "Member" ADD COLUMN     "sellerMode" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "SupplyChecklist" ADD COLUMN     "paymentMethod" TEXT NOT NULL DEFAULT 'cash';

-- AlterTable
ALTER TABLE "Income" ADD COLUMN     "expectedDate" TIMESTAMP(3),
ADD COLUMN     "isShared" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "Receivable" (
    "id" TEXT NOT NULL,
    "houseId" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'personal',
    "debtorName" TEXT NOT NULL,
    "debtorPhone" TEXT,
    "title" TEXT NOT NULL,
    "originalAmount" DECIMAL(12,2) NOT NULL,
    "discount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "amount" DECIMAL(12,2) NOT NULL,
    "saleDate" TIMESTAMP(3),
    "paymentMethod" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Receivable_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReceivableInstallment" (
    "id" TEXT NOT NULL,
    "receivableId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "paidAt" TIMESTAMP(3),

    CONSTRAINT "ReceivableInstallment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Receivable_memberId_kind_idx" ON "Receivable"("memberId", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "ReceivableInstallment_receivableId_number_key" ON "ReceivableInstallment"("receivableId", "number");

-- AddForeignKey
ALTER TABLE "Receivable" ADD CONSTRAINT "Receivable_houseId_fkey" FOREIGN KEY ("houseId") REFERENCES "House"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Receivable" ADD CONSTRAINT "Receivable_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReceivableInstallment" ADD CONSTRAINT "ReceivableInstallment_receivableId_fkey" FOREIGN KEY ("receivableId") REFERENCES "Receivable"("id") ON DELETE CASCADE ON UPDATE CASCADE;

