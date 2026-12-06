-- Dhikr is fully admin-managed. Remove the original bundled adhkar rows so
-- they do not appear in the public library or admin content list.
DELETE FROM "DhikrContent" WHERE "seedKey" IS NOT NULL;
