-- Idempotency for bookmark and collection creation.
--
-- The POST routes now return the existing row when the same request is
-- retried. These partial expression indexes enforce that guarantee under
-- concurrent requests. Prisma's schema language cannot express partial or
-- COALESCE indexes, so they live in this hand-written migration.
--
-- Deduplicate collections first: deleting a duplicate collection sets its
-- bookmarks' collectionId to NULL (onDelete: SetNull), so bookmark
-- deduplication must run afterwards.

DELETE FROM "BookmarkCollection" a
USING "BookmarkCollection" b
WHERE a."id" > b."id"
  AND a."name" = b."name"
  AND a."userId" IS NOT DISTINCT FROM b."userId"
  AND a."anonymousId" IS NOT DISTINCT FROM b."anonymousId";

DELETE FROM "Bookmark" a
USING "Bookmark" b
WHERE a."id" > b."id"
  AND a."surahNumber" = b."surahNumber"
  AND a."ayahNumber" = b."ayahNumber"
  AND a."userId" IS NOT DISTINCT FROM b."userId"
  AND a."anonymousId" IS NOT DISTINCT FROM b."anonymousId"
  AND COALESCE(a."collectionId", '') = COALESCE(b."collectionId", '');

CREATE UNIQUE INDEX "Bookmark_user_ayah_collection_key"
  ON "Bookmark" ("userId", "surahNumber", "ayahNumber", COALESCE("collectionId", ''))
  WHERE "userId" IS NOT NULL;

CREATE UNIQUE INDEX "Bookmark_anonymous_ayah_collection_key"
  ON "Bookmark" ("anonymousId", "surahNumber", "ayahNumber", COALESCE("collectionId", ''))
  WHERE "anonymousId" IS NOT NULL;

CREATE UNIQUE INDEX "BookmarkCollection_user_name_key"
  ON "BookmarkCollection" ("userId", "name")
  WHERE "userId" IS NOT NULL;

CREATE UNIQUE INDEX "BookmarkCollection_anonymous_name_key"
  ON "BookmarkCollection" ("anonymousId", "name")
  WHERE "anonymousId" IS NOT NULL;
