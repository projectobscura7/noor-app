-- AlterTable
ALTER TABLE "PushSubscription" ADD COLUMN     "lastDispatchedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "PushSendClaim" (
    "id" TEXT NOT NULL,
    "subscriptionId" TEXT NOT NULL,
    "dateKey" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PushSendClaim_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PushSendClaim_createdAt_idx" ON "PushSendClaim"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PushSendClaim_subscriptionId_dateKey_kind_key" ON "PushSendClaim"("subscriptionId", "dateKey", "kind");

-- CreateIndex
CREATE INDEX "PushSubscription_lastDispatchedAt_idx" ON "PushSubscription"("lastDispatchedAt");

-- AddForeignKey
ALTER TABLE "PushSendClaim" ADD CONSTRAINT "PushSendClaim_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "PushSubscription"("id") ON DELETE CASCADE ON UPDATE CASCADE;
