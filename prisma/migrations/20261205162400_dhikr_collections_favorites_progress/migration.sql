-- AlterTable
ALTER TABLE "DhikrContent" ADD COLUMN     "featured" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "featuredOrder" INTEGER;

-- CreateTable
CREATE TABLE "DhikrCollection" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "normalizedName" TEXT NOT NULL,
    "description" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DhikrCollection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DhikrFavorite" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "anonymousId" TEXT,
    "contentId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DhikrFavorite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DhikrProgress" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "anonymousId" TEXT,
    "contentId" TEXT NOT NULL,
    "positionSec" INTEGER NOT NULL DEFAULT 0,
    "durationSec" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DhikrProgress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_DhikrCollectionItems" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_DhikrCollectionItems_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE UNIQUE INDEX "DhikrCollection_normalizedName_key" ON "DhikrCollection"("normalizedName");

-- CreateIndex
CREATE INDEX "DhikrCollection_sortOrder_idx" ON "DhikrCollection"("sortOrder");

-- CreateIndex
CREATE INDEX "DhikrFavorite_userId_createdAt_idx" ON "DhikrFavorite"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "DhikrFavorite_anonymousId_createdAt_idx" ON "DhikrFavorite"("anonymousId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "DhikrFavorite_contentId_userId_key" ON "DhikrFavorite"("contentId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "DhikrFavorite_contentId_anonymousId_key" ON "DhikrFavorite"("contentId", "anonymousId");

-- CreateIndex
CREATE INDEX "DhikrProgress_userId_updatedAt_idx" ON "DhikrProgress"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "DhikrProgress_anonymousId_updatedAt_idx" ON "DhikrProgress"("anonymousId", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "DhikrProgress_contentId_userId_key" ON "DhikrProgress"("contentId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "DhikrProgress_contentId_anonymousId_key" ON "DhikrProgress"("contentId", "anonymousId");

-- CreateIndex
CREATE INDEX "_DhikrCollectionItems_B_index" ON "_DhikrCollectionItems"("B");

-- CreateIndex
CREATE INDEX "DhikrContent_published_featured_featuredOrder_idx" ON "DhikrContent"("published", "featured", "featuredOrder");

-- AddForeignKey
ALTER TABLE "DhikrFavorite" ADD CONSTRAINT "DhikrFavorite_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DhikrFavorite" ADD CONSTRAINT "DhikrFavorite_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "DhikrContent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DhikrProgress" ADD CONSTRAINT "DhikrProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DhikrProgress" ADD CONSTRAINT "DhikrProgress_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "DhikrContent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_DhikrCollectionItems" ADD CONSTRAINT "_DhikrCollectionItems_A_fkey" FOREIGN KEY ("A") REFERENCES "DhikrCollection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_DhikrCollectionItems" ADD CONSTRAINT "_DhikrCollectionItems_B_fkey" FOREIGN KEY ("B") REFERENCES "DhikrContent"("id") ON DELETE CASCADE ON UPDATE CASCADE;
