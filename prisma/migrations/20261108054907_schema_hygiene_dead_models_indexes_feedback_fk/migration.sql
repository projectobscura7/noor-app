/*
  Warnings:

  - You are about to drop the `Job` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `KnowledgeArticle` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Testimonial` table. If the table is not empty, all the data it contains will be lost.
  - SiteContent.value changes type String -> Json. The conversion is
    data-preserving (`USING to_jsonb`): a legacy string becomes a JSON string,
    which is what the readers expect.

*/
-- AlterTable (F272: type change without data loss)
ALTER TABLE "SiteContent" ALTER COLUMN "value" TYPE JSONB USING to_jsonb("value");
ALTER TABLE "SiteContent" ALTER COLUMN "value" SET NOT NULL;

-- DropTable
DROP TABLE "Job";

-- DropTable
DROP TABLE "KnowledgeArticle";

-- DropTable
DROP TABLE "Testimonial";

-- CreateIndex
CREATE INDEX "Ebook_createdAt_idx" ON "Ebook"("createdAt");

-- CreateIndex
CREATE INDEX "Edition_name_idx" ON "Edition"("name");

-- CreateIndex
CREATE INDEX "Feedback_userId_idx" ON "Feedback"("userId");

-- CreateIndex
CREATE INDEX "MediaFile_createdAt_idx" ON "MediaFile"("createdAt");

-- CreateIndex
CREATE INDEX "PrayerMethod_isActive_sortOrder_idx" ON "PrayerMethod"("isActive", "sortOrder");

-- CreateIndex
CREATE INDEX "ReadingProgress_userId_readAt_idx" ON "ReadingProgress"("userId", "readAt");

-- CreateIndex
CREATE INDEX "Reciter_isActive_sortOrder_idx" ON "Reciter"("isActive", "sortOrder");

-- CreateIndex
CREATE INDEX "SiteContent_section_idx" ON "SiteContent"("section");

-- CreateIndex
CREATE INDEX "SiteContent_updatedAt_idx" ON "SiteContent"("updatedAt");

-- CreateIndex
CREATE INDEX "TajweedRule_isActive_sortOrder_idx" ON "TajweedRule"("isActive", "sortOrder");

-- CreateIndex
CREATE INDEX "User_createdAt_idx" ON "User"("createdAt");

-- CreateIndex
CREATE INDEX "UserSession_lastActive_idx" ON "UserSession"("lastActive");

-- AddForeignKey
ALTER TABLE "Feedback" ADD CONSTRAINT "Feedback_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
