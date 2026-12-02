-- Index the bookmark → collection FK. Collection deletion (SET NULL), the
-- `include: { bookmarks }` relation and per-collection filters otherwise scan
-- the whole Bookmark table.
CREATE INDEX "Bookmark_collectionId_idx" ON "Bookmark"("collectionId");
