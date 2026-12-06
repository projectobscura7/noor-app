-- Seed the default Dhikr categories. These are ordinary admin-managed
-- DhikrCollection rows: admins can rename, reorder or delete them, and content
-- is assigned through the existing collection editor. The public screen calls
-- collections "Categories". Existing rows with the same normalized name (or
-- id) are left untouched, so this is safe on databases that already defined
-- some of these names by hand.
INSERT INTO "DhikrCollection" (
  "id",
  "name",
  "normalizedName",
  "description",
  "sortOrder",
  "createdAt",
  "updatedAt"
)
VALUES
  ('seed-cat-general', 'General', 'general', 'General Islamic content.', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('seed-cat-quran-studies', 'Quran Studies', 'quran studies', 'Quran sciences, recitation and study.', 10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('seed-cat-hadith', 'Hadith', 'hadith', 'Hadith collections and narrations.', 20, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('seed-cat-aqeedah', 'Aqeedah', 'aqeedah', 'Islamic creed and belief.', 30, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('seed-cat-fiqh', 'Fiqh', 'fiqh', 'Islamic jurisprudence and rulings.', 40, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('seed-cat-tafsir', 'Tafsir', 'tafsir', 'Quran commentary and explanation.', 50, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('seed-cat-seerah', 'Seerah', 'seerah', 'The life of Prophet Muhammad.', 60, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('seed-cat-islamic-history', 'Islamic History', 'islamic history', 'Islamic history and civilization.', 70, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('seed-cat-dua-dhikr', 'Dua & Dhikr', 'dua & dhikr', 'Supplications and remembrance.', 80, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('seed-cat-marriage-family', 'Marriage & Family', 'marriage & family', 'Marriage, parenting and family life.', 90, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('seed-cat-children', 'Children', 'children', 'Content for children and young learners.', 100, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('seed-cat-spirituality', 'Spirituality', 'spirituality', 'Spiritual growth and character.', 110, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('seed-cat-arabic-language', 'Arabic Language', 'arabic language', 'Arabic learning and language study.', 120, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT DO NOTHING;
