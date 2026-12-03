-- CreateEnum
CREATE TYPE "DhikrContentType" AS ENUM ('audio', 'video', 'text');

-- CreateTable
CREATE TABLE "DhikrContent" (
    "id" TEXT NOT NULL,
    "seedKey" TEXT,
    "type" "DhikrContentType" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "language" TEXT NOT NULL DEFAULT 'en',
    "arabic" TEXT,
    "transliteration" TEXT,
    "translation" TEXT,
    "source" TEXT,
    "body" TEXT,
    "mediaUrl" TEXT,
    "mediaKey" TEXT,
    "mimeType" TEXT,
    "mediaSize" INTEGER,
    "searchText" TEXT NOT NULL DEFAULT '',
    "published" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DhikrContent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DhikrContent_seedKey_key" ON "DhikrContent"("seedKey");

-- CreateIndex
CREATE INDEX "DhikrContent_type_published_sortOrder_idx" ON "DhikrContent"("type", "published", "sortOrder");

-- CreateIndex
CREATE INDEX "DhikrContent_language_idx" ON "DhikrContent"("language");

-- CreateIndex
CREATE INDEX "DhikrContent_published_createdAt_idx" ON "DhikrContent"("published", "createdAt");

-- Seed the seven bundled adhkar recordings (audio-only fallback catalogue).
INSERT INTO "DhikrContent" ("id","seedKey","type","title","description","language","arabic","transliteration","translation","source","body","mediaUrl","mediaKey","mimeType","mediaSize","searchText","published","sortOrder","createdAt","updatedAt") VALUES ('dhikr_seed_subhanallah', 'subhanallah', 'audio', 'SubhanAllah', NULL, 'ar', 'سُبْحَانَ اللَّهِ', 'SubhanAllah', 'Glory be to Allah', 'Sahih Muslim 596–597', NULL, '/audio/dhikr/subhanallah.mp3', NULL, 'audio/mpeg', NULL, 'subhanallah سبحان الله subhanallah glory be to allah sahih muslim 596–597', true, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
INSERT INTO "DhikrContent" ("id","seedKey","type","title","description","language","arabic","transliteration","translation","source","body","mediaUrl","mediaKey","mimeType","mediaSize","searchText","published","sortOrder","createdAt","updatedAt") VALUES ('dhikr_seed_alhamdulillah', 'alhamdulillah', 'audio', 'Alhamdulillah', NULL, 'ar', 'الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا وَإِلَيْهِ النُّشُورُ', 'Alhamdulillahil-ladhi ahyana ba''da ma amatana wa ilayhin-nushur', 'All praise is for Allah who gave us life after death, and to Him is the return', 'Sahih al-Bukhari 6314', NULL, '/audio/dhikr/alhamdulillah.mp3', NULL, 'audio/mpeg', NULL, 'alhamdulillah الحمد لله الذي احيانا بعد ما اماتنا واليه النشور alhamdulillahil-ladhi ahyana ba''da ma amatana wa ilayhin-nushur all praise is for allah who gave us life after death, and to him is the return sahih al-bukhari 6314', true, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
INSERT INTO "DhikrContent" ("id","seedKey","type","title","description","language","arabic","transliteration","translation","source","body","mediaUrl","mediaKey","mimeType","mediaSize","searchText","published","sortOrder","createdAt","updatedAt") VALUES ('dhikr_seed_allahuakbar', 'allahuakbar', 'audio', 'Allahu Akbar', NULL, 'ar', 'اللَّهُ أَكْبَرُ', 'Allahu Akbar', 'Allah is the Greatest', 'Sahih Muslim 596–597', NULL, '/audio/dhikr/allahuakbar.mp3', NULL, 'audio/mpeg', NULL, 'allahu akbar الله اكبر allahu akbar allah is the greatest sahih muslim 596–597', true, 2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
INSERT INTO "DhikrContent" ("id","seedKey","type","title","description","language","arabic","transliteration","translation","source","body","mediaUrl","mediaKey","mimeType","mediaSize","searchText","published","sortOrder","createdAt","updatedAt") VALUES ('dhikr_seed_lailahaillallah', 'lailahaillallah', 'audio', 'La ilaha illallah', NULL, 'ar', 'لَا إِلَهَ إِلَّا اللَّهُ', 'La ilaha illallah', 'There is no god but Allah', 'Jami'' at-Tirmidhi 3383', NULL, '/audio/dhikr/lailahaillallah.mp3', NULL, 'audio/mpeg', NULL, 'la ilaha illallah لا اله الا الله la ilaha illallah there is no god but allah jami'' at-tirmidhi 3383', true, 3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
INSERT INTO "DhikrContent" ("id","seedKey","type","title","description","language","arabic","transliteration","translation","source","body","mediaUrl","mediaKey","mimeType","mediaSize","searchText","published","sortOrder","createdAt","updatedAt") VALUES ('dhikr_seed_astaghfirullah', 'astaghfirullah', 'audio', 'Astaghfirullah', NULL, 'ar', 'أَسْتَغْفِرُ اللَّهَ وَأَتُوبُ إِلَيْهِ', 'Astaghfirullah wa atubu ilayh', 'I seek Allah''s forgiveness and turn to Him in repentance', 'Sahih Muslim 2702', NULL, '/audio/dhikr/astaghfirullah.mp3', NULL, 'audio/mpeg', NULL, 'astaghfirullah استغفر الله واتوب اليه astaghfirullah wa atubu ilayh i seek allah''s forgiveness and turn to him in repentance sahih muslim 2702', true, 4, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
INSERT INTO "DhikrContent" ("id","seedKey","type","title","description","language","arabic","transliteration","translation","source","body","mediaUrl","mediaKey","mimeType","mediaSize","searchText","published","sortOrder","createdAt","updatedAt") VALUES ('dhikr_seed_lahawla', 'lahawla', 'audio', 'La hawla wa la quwwata illa billah', NULL, 'ar', 'بِسْمِ اللَّهِ تَوَكَّلْتُ عَلَى اللَّهِ وَلَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ', 'Bismillah, tawakkaltu ''ala Allah, wa la hawla wa la quwwata illa billah', 'In the name of Allah, I place my trust in Allah; there is no power except with Allah', 'Sunan Abu Dawud 5095', NULL, '/audio/dhikr/lahawla.mp3', NULL, 'audio/mpeg', NULL, 'la hawla wa la quwwata illa billah بسم الله توكلت علي الله ولا حول ولا قوة الا بالله bismillah, tawakkaltu ''ala allah, wa la hawla wa la quwwata illa billah in the name of allah, i place my trust in allah; there is no power except with allah sunan abu dawud 5095', true, 5, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
INSERT INTO "DhikrContent" ("id","seedKey","type","title","description","language","arabic","transliteration","translation","source","body","mediaUrl","mediaKey","mimeType","mediaSize","searchText","published","sortOrder","createdAt","updatedAt") VALUES ('dhikr_seed_subhanallahiwabihamdihi', 'subhanallahiwabihamdihi', 'audio', 'SubhanAllahi wa bihamdihi', NULL, 'ar', 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ', 'SubhanAllahi wa bihamdihi', 'Glory and praise be to Allah', 'Sahih al-Bukhari 6405 · Sahih Muslim 2691', NULL, '/audio/dhikr/subhanallahiwabihamdihi.mp3', NULL, 'audio/mpeg', NULL, 'subhanallahi wa bihamdihi سبحان الله وبحمده subhanallahi wa bihamdihi glory and praise be to allah sahih al-bukhari 6405 · sahih muslim 2691', true, 6, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
