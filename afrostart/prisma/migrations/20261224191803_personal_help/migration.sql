-- CreateEnum
CREATE TYPE "LeadStatus" AS ENUM ('NEW', 'CONTACTED', 'CLIENT', 'CLOSED');

-- CreateEnum
CREATE TYPE "HelpOrderStatus" AS ENUM ('REQUESTED', 'ACCEPTED', 'IN_PROGRESS', 'BALANCE_DUE', 'DONE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "HelpPaymentStatus" AS ENUM ('PENDING', 'CONFIRMED', 'REJECTED', 'REFUNDED');

-- CreateTable
CREATE TABLE "SiteSetting" (
    "id" TEXT NOT NULL DEFAULT 'main',
    "whatsapp" TEXT NOT NULL DEFAULT '',
    "telegram" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL DEFAULT '',
    "acceptingOrders" BOOLEAN NOT NULL DEFAULT true,
    "aboutHelper" TEXT NOT NULL DEFAULT '',
    "scholarshipText" TEXT NOT NULL DEFAULT '',
    "scholarshipOpen" BOOLEAN NOT NULL DEFAULT false,
    "scholarshipCheckedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SiteSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentAccount" (
    "id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "holderName" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "instructions" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 100,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HelpPackage" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "includes" TEXT NOT NULL,
    "excludes" TEXT NOT NULL,
    "turnaround" TEXT NOT NULL,
    "priceRwf" INTEGER NOT NULL,
    "depositPct" INTEGER NOT NULL DEFAULT 100,
    "instant" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 100,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HelpPackage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Lead" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "answers" JSONB,
    "score" INTEGER,
    "route" TEXT,
    "wantsAlert" BOOLEAN NOT NULL DEFAULT false,
    "alertSentAt" TIMESTAMP(3),
    "status" "LeadStatus" NOT NULL DEFAULT 'NEW',
    "note" TEXT,
    "source" TEXT,
    "ipHash" TEXT,
    "consentedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Lead_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HelpOrder" (
    "id" TEXT NOT NULL,
    "ref" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "packageId" TEXT NOT NULL,
    "packageName" TEXT NOT NULL,
    "priceRwf" INTEGER NOT NULL,
    "depositPct" INTEGER NOT NULL,
    "discountRwf" INTEGER NOT NULL DEFAULT 0,
    "discountNote" TEXT,
    "customerName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "country" TEXT NOT NULL,
    "message" TEXT,
    "source" TEXT,
    "status" "HelpOrderStatus" NOT NULL DEFAULT 'REQUESTED',
    "adminNote" TEXT,
    "cancelReason" TEXT,
    "ipHash" TEXT,
    "termsAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acceptedAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "doneAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HelpOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HelpPayment" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "amountRwf" INTEGER NOT NULL,
    "method" TEXT NOT NULL,
    "txnId" TEXT NOT NULL,
    "status" "HelpPaymentStatus" NOT NULL DEFAULT 'PENDING',
    "note" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HelpPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HelpMessage" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "fromTeam" BOOLEAN NOT NULL,
    "system" BOOLEAN NOT NULL DEFAULT false,
    "body" TEXT NOT NULL,
    "seen" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HelpMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "HelpPackage_slug_key" ON "HelpPackage"("slug");

-- CreateIndex
CREATE INDEX "Lead_status_createdAt_idx" ON "Lead"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Lead_phone_key" ON "Lead"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "HelpOrder_ref_key" ON "HelpOrder"("ref");

-- CreateIndex
CREATE UNIQUE INDEX "HelpOrder_token_key" ON "HelpOrder"("token");

-- CreateIndex
CREATE INDEX "HelpOrder_status_createdAt_idx" ON "HelpOrder"("status", "createdAt");

-- CreateIndex
CREATE INDEX "HelpPayment_status_createdAt_idx" ON "HelpPayment"("status", "createdAt");

-- CreateIndex
CREATE INDEX "HelpPayment_txnId_idx" ON "HelpPayment"("txnId");

-- CreateIndex
CREATE INDEX "HelpMessage_orderId_createdAt_idx" ON "HelpMessage"("orderId", "createdAt");

-- AddForeignKey
ALTER TABLE "HelpOrder" ADD CONSTRAINT "HelpOrder_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "HelpPackage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HelpPayment" ADD CONSTRAINT "HelpPayment_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "HelpOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HelpMessage" ADD CONSTRAINT "HelpMessage_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "HelpOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
