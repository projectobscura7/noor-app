-- Anonymous scoping (F031/F260/F261) + feedback rating persistence.
--
-- Every column and index below is additive. Anonymous visitors now get a
-- signed device id (noor_anon cookie) stored in `anonymousId`, so their rows
-- are no longer shared through one global `userId = NULL` bucket. The
-- non-null `anonymousId` compound unique indexes make the read-then-write
-- upserts race-safe for anonymous callers (Postgres treats NULL userIds as
-- distinct, so the userId indexes cannot do it).

-- AlterTable
ALTER TABLE "Bookmark" ADD COLUMN     "anonymousId" TEXT;

-- AlterTable
ALTER TABLE "BookmarkCollection" ADD COLUMN     "anonymousId" TEXT;

-- AlterTable
ALTER TABLE "DhikrSession" ADD COLUMN     "anonymousId" TEXT;

-- AlterTable
ALTER TABLE "Feedback" ADD COLUMN     "rating" INTEGER;

-- AlterTable
ALTER TABLE "LastRead" ADD COLUMN     "anonymousId" TEXT;

-- AlterTable
ALTER TABLE "PrayerLog" ADD COLUMN     "anonymousId" TEXT;

-- AlterTable
ALTER TABLE "ReadingProgress" ADD COLUMN     "anonymousId" TEXT;

-- CreateIndex
CREATE INDEX "Bookmark_anonymousId_idx" ON "Bookmark"("anonymousId");

-- CreateIndex
CREATE INDEX "BookmarkCollection_anonymousId_idx" ON "BookmarkCollection"("anonymousId");

-- CreateIndex
CREATE INDEX "DhikrSession_anonymousId_date_idx" ON "DhikrSession"("anonymousId", "date");

-- CreateIndex
CREATE INDEX "LastRead_anonymousId_idx" ON "LastRead"("anonymousId");

-- CreateIndex
CREATE INDEX "PrayerLog_anonymousId_idx" ON "PrayerLog"("anonymousId");

-- CreateIndex
CREATE UNIQUE INDEX "PrayerLog_date_anonymousId_key" ON "PrayerLog"("date", "anonymousId");

-- CreateIndex
CREATE INDEX "ReadingProgress_anonymousId_idx" ON "ReadingProgress"("anonymousId");

-- CreateIndex
CREATE UNIQUE INDEX "ReadingProgress_surahNumber_ayahNumber_anonymousId_key" ON "ReadingProgress"("surahNumber", "ayahNumber", "anonymousId");
