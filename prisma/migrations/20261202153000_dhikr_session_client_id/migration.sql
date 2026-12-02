-- AlterTable
ALTER TABLE "DhikrSession" ADD COLUMN "clientId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "DhikrSession_userId_clientId_key" ON "DhikrSession"("userId", "clientId");

-- CreateIndex
CREATE UNIQUE INDEX "DhikrSession_anonymousId_clientId_key" ON "DhikrSession"("anonymousId", "clientId");
