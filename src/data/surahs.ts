import { SurahInfo, JuzInfo, Reciter } from '@/lib/quran-types';

export const SURAH_COUNT = 114;
export const JUZ_COUNT = 30;

export const surahs: SurahInfo[] = [
  { number: 1, name: "الفاتحة", englishName: "Al-Fatihah", englishNameTranslation: "The Opening", numberOfAyahs: 7, revelationType: "Meccan" },
  { number: 2, name: "البقرة", englishName: "Al-Baqarah", englishNameTranslation: "The Cow", numberOfAyahs: 286, revelationType: "Medinan" },
  { number: 3, name: "آل عمران", englishName: "Aal-Imran", englishNameTranslation: "The Family of Imran", numberOfAyahs: 200, revelationType: "Medinan" },
  { number: 4, name: "النساء", englishName: "An-Nisa", englishNameTranslation: "The Women", numberOfAyahs: 176, revelationType: "Medinan" },
  { number: 5, name: "المائدة", englishName: "Al-Ma'idah", englishNameTranslation: "The Table Spread", numberOfAyahs: 120, revelationType: "Medinan" },
  { number: 6, name: "الأنعام", englishName: "Al-An'am", englishNameTranslation: "The Cattle", numberOfAyahs: 165, revelationType: "Meccan" },
  { number: 7, name: "الأعراف", englishName: "Al-A'raf", englishNameTranslation: "The Heights", numberOfAyahs: 206, revelationType: "Meccan" },
  { number: 8, name: "الأنفال", englishName: "Al-Anfal", englishNameTranslation: "The Spoils of War", numberOfAyahs: 75, revelationType: "Medinan" },
  { number: 9, name: "التوبة", englishName: "At-Tawbah", englishNameTranslation: "The Repentance", numberOfAyahs: 129, revelationType: "Medinan" },
  { number: 10, name: "يونس", englishName: "Yunus", englishNameTranslation: "Jonah", numberOfAyahs: 109, revelationType: "Meccan" },
  { number: 11, name: "هود", englishName: "Hud", englishNameTranslation: "Hud", numberOfAyahs: 123, revelationType: "Meccan" },
  { number: 12, name: "يوسف", englishName: "Yusuf", englishNameTranslation: "Joseph", numberOfAyahs: 111, revelationType: "Meccan" },
  { number: 13, name: "الرعد", englishName: "Ar-Ra'd", englishNameTranslation: "The Thunder", numberOfAyahs: 43, revelationType: "Medinan" },
  { number: 14, name: "إبراهيم", englishName: "Ibrahim", englishNameTranslation: "Abraham", numberOfAyahs: 52, revelationType: "Meccan" },
  { number: 15, name: "الحجر", englishName: "Al-Hijr", englishNameTranslation: "The Rocky Tract", numberOfAyahs: 99, revelationType: "Meccan" },
  { number: 16, name: "النحل", englishName: "An-Nahl", englishNameTranslation: "The Bee", numberOfAyahs: 128, revelationType: "Meccan" },
  { number: 17, name: "الإسراء", englishName: "Al-Isra", englishNameTranslation: "The Night Journey", numberOfAyahs: 111, revelationType: "Meccan" },
  { number: 18, name: "الكهف", englishName: "Al-Kahf", englishNameTranslation: "The Cave", numberOfAyahs: 110, revelationType: "Meccan" },
  { number: 19, name: "مريم", englishName: "Maryam", englishNameTranslation: "Mary", numberOfAyahs: 98, revelationType: "Meccan" },
  { number: 20, name: "طه", englishName: "Ta-Ha", englishNameTranslation: "Ta-Ha", numberOfAyahs: 135, revelationType: "Meccan" },
  { number: 21, name: "الأنبياء", englishName: "Al-Anbiya", englishNameTranslation: "The Prophets", numberOfAyahs: 112, revelationType: "Meccan" },
  { number: 22, name: "الحج", englishName: "Al-Hajj", englishNameTranslation: "The Pilgrimage", numberOfAyahs: 78, revelationType: "Medinan" },
  { number: 23, name: "المؤمنون", englishName: "Al-Mu'minun", englishNameTranslation: "The Believers", numberOfAyahs: 118, revelationType: "Meccan" },
  { number: 24, name: "النور", englishName: "An-Nur", englishNameTranslation: "The Light", numberOfAyahs: 64, revelationType: "Medinan" },
  { number: 25, name: "الفرقان", englishName: "Al-Furqan", englishNameTranslation: "The Criterion", numberOfAyahs: 77, revelationType: "Meccan" },
  { number: 26, name: "الشعراء", englishName: "Ash-Shu'ara", englishNameTranslation: "The Poets", numberOfAyahs: 227, revelationType: "Meccan" },
  { number: 27, name: "النمل", englishName: "An-Naml", englishNameTranslation: "The Ant", numberOfAyahs: 93, revelationType: "Meccan" },
  { number: 28, name: "القصص", englishName: "Al-Qasas", englishNameTranslation: "The Stories", numberOfAyahs: 88, revelationType: "Meccan" },
  { number: 29, name: "العنكبوت", englishName: "Al-Ankabut", englishNameTranslation: "The Spider", numberOfAyahs: 69, revelationType: "Meccan" },
  { number: 30, name: "الروم", englishName: "Ar-Rum", englishNameTranslation: "The Romans", numberOfAyahs: 60, revelationType: "Meccan" },
  { number: 31, name: "لقمان", englishName: "Luqman", englishNameTranslation: "Luqman", numberOfAyahs: 34, revelationType: "Meccan" },
  { number: 32, name: "السجدة", englishName: "As-Sajdah", englishNameTranslation: "The Prostration", numberOfAyahs: 30, revelationType: "Meccan" },
  { number: 33, name: "الأحزاب", englishName: "Al-Ahzab", englishNameTranslation: "The Combined Forces", numberOfAyahs: 73, revelationType: "Medinan" },
  { number: 34, name: "سبأ", englishName: "Saba", englishNameTranslation: "Sheba", numberOfAyahs: 54, revelationType: "Meccan" },
  { number: 35, name: "فاطر", englishName: "Fatir", englishNameTranslation: "Originator", numberOfAyahs: 45, revelationType: "Meccan" },
  { number: 36, name: "يس", englishName: "Ya-Sin", englishNameTranslation: "Ya Sin", numberOfAyahs: 83, revelationType: "Meccan" },
  { number: 37, name: "الصافات", englishName: "As-Saffat", englishNameTranslation: "Those who set the Ranks", numberOfAyahs: 182, revelationType: "Meccan" },
  { number: 38, name: "ص", englishName: "Sad", englishNameTranslation: "The Letter Sad", numberOfAyahs: 88, revelationType: "Meccan" },
  { number: 39, name: "الزمر", englishName: "Az-Zumar", englishNameTranslation: "The Troops", numberOfAyahs: 75, revelationType: "Meccan" },
  { number: 40, name: "غافر", englishName: "Ghafir", englishNameTranslation: "The Forgiver", numberOfAyahs: 85, revelationType: "Meccan" },
  { number: 41, name: "فصلت", englishName: "Fussilat", englishNameTranslation: "Explained in Detail", numberOfAyahs: 54, revelationType: "Meccan" },
  { number: 42, name: "الشورى", englishName: "Ash-Shura", englishNameTranslation: "The Consultation", numberOfAyahs: 53, revelationType: "Meccan" },
  { number: 43, name: "الزخرف", englishName: "Az-Zukhruf", englishNameTranslation: "The Ornaments of Gold", numberOfAyahs: 89, revelationType: "Meccan" },
  { number: 44, name: "الدخان", englishName: "Ad-Dukhan", englishNameTranslation: "The Smoke", numberOfAyahs: 59, revelationType: "Meccan" },
  { number: 45, name: "الجاثية", englishName: "Al-Jathiyah", englishNameTranslation: "The Crouching", numberOfAyahs: 37, revelationType: "Meccan" },
  { number: 46, name: "الأحقاف", englishName: "Al-Ahqaf", englishNameTranslation: "The Wind-Curved Sandhills", numberOfAyahs: 35, revelationType: "Meccan" },
  { number: 47, name: "محمد", englishName: "Muhammad", englishNameTranslation: "Muhammad", numberOfAyahs: 38, revelationType: "Medinan" },
  { number: 48, name: "الفتح", englishName: "Al-Fath", englishNameTranslation: "The Victory", numberOfAyahs: 29, revelationType: "Medinan" },
  { number: 49, name: "الحجرات", englishName: "Al-Hujurat", englishNameTranslation: "The Rooms", numberOfAyahs: 18, revelationType: "Medinan" },
  { number: 50, name: "ق", englishName: "Qaf", englishNameTranslation: "The Letter Qaf", numberOfAyahs: 45, revelationType: "Meccan" },
  { number: 51, name: "الذاريات", englishName: "Adh-Dhariyat", englishNameTranslation: "The Winnowing Winds", numberOfAyahs: 60, revelationType: "Meccan" },
  { number: 52, name: "الطور", englishName: "At-Tur", englishNameTranslation: "The Mount", numberOfAyahs: 49, revelationType: "Meccan" },
  { number: 53, name: "النجم", englishName: "An-Najm", englishNameTranslation: "The Star", numberOfAyahs: 62, revelationType: "Meccan" },
  { number: 54, name: "القمر", englishName: "Al-Qamar", englishNameTranslation: "The Moon", numberOfAyahs: 55, revelationType: "Meccan" },
  { number: 55, name: "الرحمن", englishName: "Ar-Rahman", englishNameTranslation: "The Beneficent", numberOfAyahs: 78, revelationType: "Medinan" },
  { number: 56, name: "الواقعة", englishName: "Al-Waqi'ah", englishNameTranslation: "The Inevitable", numberOfAyahs: 96, revelationType: "Meccan" },
  { number: 57, name: "الحديد", englishName: "Al-Hadid", englishNameTranslation: "The Iron", numberOfAyahs: 29, revelationType: "Medinan" },
  { number: 58, name: "المجادلة", englishName: "Al-Mujadilah", englishNameTranslation: "The Pleading Woman", numberOfAyahs: 22, revelationType: "Medinan" },
  { number: 59, name: "الحشر", englishName: "Al-Hashr", englishNameTranslation: "The Exile", numberOfAyahs: 24, revelationType: "Medinan" },
  { number: 60, name: "الممتحنة", englishName: "Al-Mumtahanah", englishNameTranslation: "She that is to be examined", numberOfAyahs: 13, revelationType: "Medinan" },
  { number: 61, name: "الصف", englishName: "As-Saff", englishNameTranslation: "The Ranks", numberOfAyahs: 14, revelationType: "Medinan" },
  { number: 62, name: "الجمعة", englishName: "Al-Jumu'ah", englishNameTranslation: "The Congregation", numberOfAyahs: 11, revelationType: "Medinan" },
  { number: 63, name: "المنافقون", englishName: "Al-Munafiqun", englishNameTranslation: "The Hypocrites", numberOfAyahs: 11, revelationType: "Medinan" },
  { number: 64, name: "التغابن", englishName: "At-Taghabun", englishNameTranslation: "The Mutual Disillusion", numberOfAyahs: 18, revelationType: "Medinan" },
  { number: 65, name: "الطلاق", englishName: "At-Talaq", englishNameTranslation: "The Divorce", numberOfAyahs: 12, revelationType: "Medinan" },
  { number: 66, name: "التحريم", englishName: "At-Tahrim", englishNameTranslation: "The Prohibition", numberOfAyahs: 12, revelationType: "Medinan" },
  { number: 67, name: "الملك", englishName: "Al-Mulk", englishNameTranslation: "The Sovereignty", numberOfAyahs: 30, revelationType: "Meccan" },
  { number: 68, name: "القلم", englishName: "Al-Qalam", englishNameTranslation: "The Pen", numberOfAyahs: 52, revelationType: "Meccan" },
  { number: 69, name: "الحاقة", englishName: "Al-Haqqah", englishNameTranslation: "The Reality", numberOfAyahs: 52, revelationType: "Meccan" },
  { number: 70, name: "المعارج", englishName: "Al-Ma'arij", englishNameTranslation: "The Ascending Stairways", numberOfAyahs: 44, revelationType: "Meccan" },
  { number: 71, name: "نوح", englishName: "Nuh", englishNameTranslation: "Noah", numberOfAyahs: 28, revelationType: "Meccan" },
  { number: 72, name: "الجن", englishName: "Al-Jinn", englishNameTranslation: "The Jinn", numberOfAyahs: 28, revelationType: "Meccan" },
  { number: 73, name: "المزمل", englishName: "Al-Muzzammil", englishNameTranslation: "The Enshrouded One", numberOfAyahs: 20, revelationType: "Meccan" },
  { number: 74, name: "المدثر", englishName: "Al-Muddathir", englishNameTranslation: "The Cloaked One", numberOfAyahs: 56, revelationType: "Meccan" },
  { number: 75, name: "القيامة", englishName: "Al-Qiyamah", englishNameTranslation: "The Resurrection", numberOfAyahs: 40, revelationType: "Meccan" },
  { number: 76, name: "الإنسان", englishName: "Al-Insan", englishNameTranslation: "The Man", numberOfAyahs: 31, revelationType: "Medinan" },
  { number: 77, name: "المرسلات", englishName: "Al-Mursalat", englishNameTranslation: "The Emissaries", numberOfAyahs: 50, revelationType: "Meccan" },
  { number: 78, name: "النبأ", englishName: "An-Naba", englishNameTranslation: "The Tidings", numberOfAyahs: 40, revelationType: "Meccan" },
  { number: 79, name: "النازعات", englishName: "An-Nazi'at", englishNameTranslation: "Those who drag forth", numberOfAyahs: 46, revelationType: "Meccan" },
  { number: 80, name: "عبس", englishName: "Abasa", englishNameTranslation: "He Frowned", numberOfAyahs: 42, revelationType: "Meccan" },
  { number: 81, name: "التكوير", englishName: "At-Takwir", englishNameTranslation: "The Overthrowing", numberOfAyahs: 29, revelationType: "Meccan" },
  { number: 82, name: "الانفطار", englishName: "Al-Infitar", englishNameTranslation: "The Cleaving", numberOfAyahs: 19, revelationType: "Meccan" },
  { number: 83, name: "المطففين", englishName: "Al-Mutaffifin", englishNameTranslation: "The Defrauding", numberOfAyahs: 36, revelationType: "Meccan" },
  { number: 84, name: "الانشقاق", englishName: "Al-Inshiqaq", englishNameTranslation: "The Sundering", numberOfAyahs: 25, revelationType: "Meccan" },
  { number: 85, name: "البروج", englishName: "Al-Buruj", englishNameTranslation: "The Mansions of the Stars", numberOfAyahs: 22, revelationType: "Meccan" },
  { number: 86, name: "الطارق", englishName: "At-Tariq", englishNameTranslation: "The Morning Star", numberOfAyahs: 17, revelationType: "Meccan" },
  { number: 87, name: "الأعلى", englishName: "Al-A'la", englishNameTranslation: "The Most High", numberOfAyahs: 19, revelationType: "Meccan" },
  { number: 88, name: "الغاشية", englishName: "Al-Ghashiyah", englishNameTranslation: "The Overwhelming", numberOfAyahs: 26, revelationType: "Meccan" },
  { number: 89, name: "الفجر", englishName: "Al-Fajr", englishNameTranslation: "The Dawn", numberOfAyahs: 30, revelationType: "Meccan" },
  { number: 90, name: "البلد", englishName: "Al-Balad", englishNameTranslation: "The City", numberOfAyahs: 20, revelationType: "Meccan" },
  { number: 91, name: "الشمس", englishName: "Ash-Shams", englishNameTranslation: "The Sun", numberOfAyahs: 15, revelationType: "Meccan" },
  { number: 92, name: "الليل", englishName: "Al-Layl", englishNameTranslation: "The Night", numberOfAyahs: 21, revelationType: "Meccan" },
  { number: 93, name: "الضحى", englishName: "Ad-Duhaa", englishNameTranslation: "The Morning Hours", numberOfAyahs: 11, revelationType: "Meccan" },
  { number: 94, name: "الشرح", englishName: "Ash-Sharh", englishNameTranslation: "The Relief", numberOfAyahs: 8, revelationType: "Meccan" },
  { number: 95, name: "التين", englishName: "At-Tin", englishNameTranslation: "The Fig", numberOfAyahs: 8, revelationType: "Meccan" },
  { number: 96, name: "العلق", englishName: "Al-Alaq", englishNameTranslation: "The Clot", numberOfAyahs: 19, revelationType: "Meccan" },
  { number: 97, name: "القدر", englishName: "Al-Qadr", englishNameTranslation: "The Power", numberOfAyahs: 5, revelationType: "Meccan" },
  { number: 98, name: "البينة", englishName: "Al-Bayyinah", englishNameTranslation: "The Clear Proof", numberOfAyahs: 8, revelationType: "Medinan" },
  { number: 99, name: "الزلزلة", englishName: "Az-Zalzalah", englishNameTranslation: "The Earthquake", numberOfAyahs: 8, revelationType: "Medinan" },
  { number: 100, name: "العاديات", englishName: "Al-Adiyat", englishNameTranslation: "The Chargers", numberOfAyahs: 11, revelationType: "Meccan" },
  { number: 101, name: "القارعة", englishName: "Al-Qari'ah", englishNameTranslation: "The Calamity", numberOfAyahs: 11, revelationType: "Meccan" },
  { number: 102, name: "التكاثر", englishName: "At-Takathur", englishNameTranslation: "The Rivalry in world increase", numberOfAyahs: 8, revelationType: "Meccan" },
  { number: 103, name: "العصر", englishName: "Al-Asr", englishNameTranslation: "The Declining Day", numberOfAyahs: 3, revelationType: "Meccan" },
  { number: 104, name: "الهمزة", englishName: "Al-Humazah", englishNameTranslation: "The Traducer", numberOfAyahs: 9, revelationType: "Meccan" },
  { number: 105, name: "الفيل", englishName: "Al-Fil", englishNameTranslation: "The Elephant", numberOfAyahs: 5, revelationType: "Meccan" },
  { number: 106, name: "قريش", englishName: "Quraysh", englishNameTranslation: "Quraysh", numberOfAyahs: 4, revelationType: "Meccan" },
  { number: 107, name: "الماعون", englishName: "Al-Ma'un", englishNameTranslation: "The Small Kindnesses", numberOfAyahs: 7, revelationType: "Meccan" },
  { number: 108, name: "الكوثر", englishName: "Al-Kawthar", englishNameTranslation: "The Abundance", numberOfAyahs: 3, revelationType: "Meccan" },
  { number: 109, name: "الكافرون", englishName: "Al-Kafirun", englishNameTranslation: "The Disbelievers", numberOfAyahs: 6, revelationType: "Meccan" },
  { number: 110, name: "النصر", englishName: "An-Nasr", englishNameTranslation: "The Divine Support", numberOfAyahs: 3, revelationType: "Medinan" },
  { number: 111, name: "المسد", englishName: "Al-Masad", englishNameTranslation: "The Palm Fiber", numberOfAyahs: 5, revelationType: "Meccan" },
  { number: 112, name: "الإخلاص", englishName: "Al-Ikhlas", englishNameTranslation: "The Sincerity", numberOfAyahs: 4, revelationType: "Meccan" },
  { number: 113, name: "الفلق", englishName: "Al-Falaq", englishNameTranslation: "The Daybreak", numberOfAyahs: 5, revelationType: "Meccan" },
  { number: 114, name: "الناس", englishName: "An-Nas", englishNameTranslation: "Mankind", numberOfAyahs: 6, revelationType: "Meccan" },
];

export const juzData: JuzInfo[] = [
  { number: 1, surahNumbers: [1, 2], ayahStart: { surah: 1, ayah: 1 }, ayahEnd: { surah: 2, ayah: 141 } },
  { number: 2, surahNumbers: [2], ayahStart: { surah: 2, ayah: 142 }, ayahEnd: { surah: 2, ayah: 252 } },
  { number: 3, surahNumbers: [2, 3], ayahStart: { surah: 2, ayah: 253 }, ayahEnd: { surah: 3, ayah: 92 } },
  { number: 4, surahNumbers: [3, 4], ayahStart: { surah: 3, ayah: 93 }, ayahEnd: { surah: 4, ayah: 23 } },
  { number: 5, surahNumbers: [4, 5], ayahStart: { surah: 4, ayah: 24 }, ayahEnd: { surah: 5, ayah: 81 } },
  { number: 6, surahNumbers: [5, 6], ayahStart: { surah: 5, ayah: 82 }, ayahEnd: { surah: 6, ayah: 110 } },
  { number: 7, surahNumbers: [6, 7], ayahStart: { surah: 6, ayah: 111 }, ayahEnd: { surah: 7, ayah: 87 } },
  { number: 8, surahNumbers: [7, 8], ayahStart: { surah: 7, ayah: 88 }, ayahEnd: { surah: 8, ayah: 40 } },
  { number: 9, surahNumbers: [8, 9], ayahStart: { surah: 8, ayah: 41 }, ayahEnd: { surah: 9, ayah: 92 } },
  { number: 10, surahNumbers: [9, 10], ayahStart: { surah: 9, ayah: 93 }, ayahEnd: { surah: 10, ayah: 109 } },
  { number: 11, surahNumbers: [11, 12], ayahStart: { surah: 11, ayah: 1 }, ayahEnd: { surah: 12, ayah: 52 } },
  { number: 12, surahNumbers: [12, 13], ayahStart: { surah: 12, ayah: 53 }, ayahEnd: { surah: 14, ayah: 52 } },
  { number: 13, surahNumbers: [14, 15], ayahStart: { surah: 15, ayah: 1 }, ayahEnd: { surah: 16, ayah: 128 } },
  { number: 14, surahNumbers: [16, 17], ayahStart: { surah: 17, ayah: 1 }, ayahEnd: { surah: 18, ayah: 74 } },
  { number: 15, surahNumbers: [18, 19], ayahStart: { surah: 18, ayah: 75 }, ayahEnd: { surah: 20, ayah: 135 } },
  { number: 16, surahNumbers: [21, 22], ayahStart: { surah: 21, ayah: 1 }, ayahEnd: { surah: 22, ayah: 78 } },
  { number: 17, surahNumbers: [23, 25], ayahStart: { surah: 23, ayah: 1 }, ayahEnd: { surah: 25, ayah: 20 } },
  { number: 18, surahNumbers: [25, 27], ayahStart: { surah: 25, ayah: 21 }, ayahEnd: { surah: 27, ayah: 55 } },
  { number: 19, surahNumbers: [27, 29], ayahStart: { surah: 27, ayah: 56 }, ayahEnd: { surah: 29, ayah: 45 } },
  { number: 20, surahNumbers: [29, 33], ayahStart: { surah: 29, ayah: 46 }, ayahEnd: { surah: 33, ayah: 30 } },
  { number: 21, surahNumbers: [33, 35], ayahStart: { surah: 33, ayah: 31 }, ayahEnd: { surah: 36, ayah: 27 } },
  { number: 22, surahNumbers: [36, 39], ayahStart: { surah: 36, ayah: 28 }, ayahEnd: { surah: 39, ayah: 31 } },
  { number: 23, surahNumbers: [39, 41], ayahStart: { surah: 39, ayah: 32 }, ayahEnd: { surah: 41, ayah: 46 } },
  { number: 24, surahNumbers: [41, 45], ayahStart: { surah: 41, ayah: 47 }, ayahEnd: { surah: 45, ayah: 37 } },
  { number: 25, surahNumbers: [45, 51], ayahStart: { surah: 46, ayah: 1 }, ayahEnd: { surah: 51, ayah: 30 } },
  { number: 26, surahNumbers: [51, 57], ayahStart: { surah: 51, ayah: 31 }, ayahEnd: { surah: 57, ayah: 29 } },
  { number: 27, surahNumbers: [58, 66], ayahStart: { surah: 58, ayah: 1 }, ayahEnd: { surah: 66, ayah: 12 } },
  { number: 28, surahNumbers: [67, 77], ayahStart: { surah: 67, ayah: 1 }, ayahEnd: { surah: 77, ayah: 50 } },
  { number: 29, surahNumbers: [78, 114], ayahStart: { surah: 78, ayah: 1 }, ayahEnd: { surah: 114, ayah: 6 } },
  { number: 30, surahNumbers: [78, 114], ayahStart: { surah: 78, ayah: 1 }, ayahEnd: { surah: 114, ayah: 6 } },
];

// Per-ayah reciters — all with individual ayah MP3 files
// Source: cdn.islamic.network (quality field) and everyayah.com (folder field)
export const reciters: Reciter[] = [
  // ── everyayah.com reciters ────────────────────────────
  { id: 'Alafasy', name: 'Mishary Rashid Alafasy', nameArabic: 'مشاري راشد العفاسي', style: 'Murattal', folder: 'Alafasy_128kbps' },
  { id: 'Abdul_Basit_Mujawwad', name: 'Abdul Basit (Mujawwad)', nameArabic: 'عبد الباسط عبد الصمد', style: 'Mujawwad', folder: 'Abdul_Basit_Mujawwad_128kbps' },
  { id: 'Abdul_Basit_Murattal', name: 'Abdul Basit (Murattal)', nameArabic: 'عبد الباسط عبد الصمد', style: 'Murattal', folder: 'Abdul_Basit_Murattal_192kbps' },
  { id: 'Husary', name: 'Mahmoud Khalil Al-Husary', nameArabic: 'محمود خليل الحصري', style: 'Murattal', folder: 'Husary_128kbps' },
  { id: 'Husary_Mujawwad', name: 'Al-Husary (Mujawwad)', nameArabic: 'محمود خليل الحصري', style: 'Mujawwad', folder: 'Husary_128kbps_Mujawwad' },
  { id: 'Husary_Muallim', name: 'Al-Husary (Muallim)', nameArabic: 'المعلم', style: 'Muallim', folder: 'Husary_Muallim_128kbps' },
  { id: 'Minshawy_Mujawwad', name: 'Minshawi (Mujawwad)', nameArabic: 'محمد صديق المنشاوي', style: 'Mujawwad', folder: 'Minshawy_Mujawwad_192kbps' },
  { id: 'Minshawy_Murattal', name: 'Minshawi (Murattal)', nameArabic: 'محمد صديق المنشاوي', style: 'Murattal', folder: 'Minshawy_Murattal_128kbps' },
  { id: 'ahmed_al_ajamy', name: 'Ahmed Al-Ajamy', nameArabic: 'أحمد العجمي', style: 'Murattal', folder: 'ahmed_ibn_ali_al_ajamy_128kbps' },
  { id: 'Abdurrahmaan_As-Sudais', name: 'Abdul Rahman Al-Sudais', nameArabic: 'عبد الرحمن السديس', style: 'Murattal', folder: 'Abdurrahmaan_As-Sudais_192kbps' },
  { id: 'Abdullah_Basfar', name: 'Abdullah Basfar', nameArabic: 'عبد الله بصفر', style: 'Murattal', folder: 'Abdullah_Basfar_192kbps' },
  { id: 'Muhammad_Ayyoub', name: 'Muhammad Ayyoub', nameArabic: 'محمد أيوب', style: 'Murattal', folder: 'Muhammad_Ayyoub_128kbps' },
  { id: 'Abu_Bakr_Ash-Shaatree', name: 'Abu Bakr Al-Shatri', nameArabic: 'أبو بكر الشاطري', style: 'Murattal', folder: 'Abu_Bakr_Ash-Shaatree_128kbps' },
  { id: 'Nasser_Alqatami', name: 'Nasser Al Qatami', nameArabic: 'ناصر القطامي', style: 'Murattal', folder: 'Nasser_Alqatami_128kbps' },
  { id: 'MaherAlMuaiqly', name: 'Maher Al Muaiqly', nameArabic: 'ماهر المعيقلي', style: 'Murattal', folder: 'MaherAlMuaiqly128kbps' },
  { id: 'Saood_ash-Shuraym', name: 'Saud Al Shuraim', nameArabic: 'سعود الشريم', style: 'Murattal', folder: 'Saood_ash-Shuraym_128kbps' },
  { id: 'Abdullaah_Al-Juhaynee', name: 'Abdullah Al Juhani', nameArabic: 'عبد الله الجهني', style: 'Murattal', folder: 'Abdullaah_3awwaad_Al-Juhaynee_128kbps' },
  { id: 'Ali_Jaber', name: 'Ali Jaber', nameArabic: 'علي جابر', style: 'Murattal', folder: 'Ali_Jaber_64kbps' },
  { id: 'Muhammad_Jibreel', name: 'Muhammad Jibril', nameArabic: 'محمد جبريل', style: 'Murattal', folder: 'Muhammad_Jibreel_128kbps' },
  { id: 'Fares_Abbad', name: 'Fares Abbad', nameArabic: 'فارس عباد', style: 'Murattal', folder: 'Fares_Abbad_64kbps' },
  { id: 'Salaah_Bukhatir', name: 'Salah Bukhatir', nameArabic: 'صلاح بوخاطر', style: 'Murattal', folder: 'Salaah_AbdulRahman_Bukhatir_128kbps' },
  { id: 'Yasser_Ad-Dussary', name: 'Yasser Al Dosari', nameArabic: 'ياسر الدوسري', style: 'Murattal', folder: 'Yasser_Ad-Dussary_128kbps' },
  { id: 'Hani_Rifai', name: 'Hani Rifai', nameArabic: 'هاني الرفاعي', style: 'Murattal', folder: 'Hani_Rifai_192kbps' },
  { id: 'Hudhaify', name: 'Ali Al Hudhaifi', nameArabic: 'علي الحذيفي', style: 'Murattal', folder: 'Hudhaify_128kbps' },
  { id: 'Ibrahim_Akhdar', name: 'Ibrahim Al-Akhdar', nameArabic: 'إبراهيم الأخضر', style: 'Murattal', folder: 'Ibrahim_Akhdar_64kbps' },
  { id: 'khalefa_al_tunaiji', name: 'Khalifa Al Tunaiji', nameArabic: 'خليفة الطنيجي', style: 'Murattal', folder: 'khalefa_al_tunaiji_64kbps' },
  { id: 'Muhsin_Al_Qasim', name: 'Muhsin Al Qasim', nameArabic: 'محسن القاسم', style: 'Murattal', folder: 'Muhsin_Al_Qasim_192kbps' },
  { id: 'Salah_Al_Budair', name: 'Salah Al Budair', nameArabic: 'صلاح البدير', style: 'Murattal', folder: 'Salah_Al_Budair_128kbps' },
  { id: 'Mohammad_al_Tablaway', name: 'Mohammad Al Tablaway', nameArabic: 'محمد الطبلاوي', style: 'Mujawwad', folder: 'Mohammad_al_Tablaway_128kbps' },
  { id: 'Mahmoud_Ali_Al-Banna', name: 'Mahmoud Ali Al-Banna', nameArabic: 'محمود علي البنا', style: 'Mujawwad', folder: 'mahmoud_ali_al_banna_32kbps' },
  { id: 'Akram_AlAlaqimy', name: 'Akram Al Alaqimy', nameArabic: 'أكرم العلاقمي', style: 'Murattal', folder: 'Akram_AlAlaqimy_128kbps' },
  { id: 'Yaser_Salamah', name: 'Yaser Salamah', nameArabic: 'ياسر سلامة', style: 'Murattal', folder: 'Yaser_Salamah_128kbps' },
  { id: 'Ahmed_Neana', name: 'Ahmed Neana', nameArabic: 'أحمد نعينع', style: 'Mujawwad', folder: 'Ahmed_Neana_128kbps' },
  { id: 'Sahl_Yassin', name: 'Sahl Yassin', nameArabic: 'سهل ياسين', style: 'Murattal', folder: 'Sahl_Yassin_128kbps' },
  { id: 'Muhammad_AbdulKareem', name: 'Muhammad AbdulKareem', nameArabic: 'محمد عبد الكريم', style: 'Murattal', folder: 'Muhammad_AbdulKareem_128kbps' },

  // ── cdn.islamic.network reciters (fallback for IDs used in localStorage) ──
  { id: 'ar.alafasy', name: 'Mishary Rashid Alafasy', nameArabic: 'مشاري راشد العفاسي', style: 'Mujawwad', quality: 64 },
  { id: 'ar.abdulsamad', name: 'Abdul Basit Abdus Samad', nameArabic: 'عبد الباسط عبد الصمد', style: 'Mujawwad', quality: 64 },
  { id: 'ar.husary', name: 'Mahmoud Khalil Al-Husary', nameArabic: 'محمود خليل الحصري', style: 'Mujawwad', quality: 64 },
  { id: 'ar.minshawi', name: 'Mohamed Siddiq Al-Minshawi', nameArabic: 'محمد صديق المنشاوي', style: 'Mujawwad', quality: 128 },
  { id: 'ar.ahmedajamy', name: 'Ahmed Al-Ajamy', nameArabic: 'أحمد العجمي', style: 'Mujawwad', quality: 64 },
  { id: 'ar.abdullahbasfar', name: 'Abdullah Basfar', nameArabic: 'عبد الله بصفر', style: 'Murattal', quality: 64 },
  { id: 'ar.abdurrahmaansudais', name: 'Abdul Rahman Al-Sudais', nameArabic: 'عبد الرحمن السديس', style: 'Murattal', quality: 64 },
  { id: 'ar.muhammadayyoub', name: 'Muhammad Ayyoub', nameArabic: 'محمد أيوب', style: 'Murattal', quality: 128 },
];

export const translationOptions = [
  // English
  { id: 'en.sahih', name: 'Sahih International', language: 'English', author: '' },
  { id: 'en.yusufali', name: 'Yusuf Ali', language: 'English', author: 'Abdullah Yusuf Ali' },
  { id: 'en.pickthall', name: 'Pickthall', language: 'English', author: 'Mohammad Marmaduke Pickthall' },
  { id: 'en.asad', name: 'The Message of the Quran', language: 'English', author: 'Muhammad Asad' },
  // South Caucasian
  { id: 'az.musayev', name: 'Quran Tərcüməsi — Musayev', language: 'Azerbaijani', author: 'Alikhan Musayev' },
  { id: 'az.mammadaliyev', name: 'Quran Tərcüməsi — Məmmədəliyev', language: 'Azerbaijani', author: 'Vasim Məmmədəliyev & Ziya Bünyadov' },
  // Asian
  { id: 'ur.jalandhry', name: 'Jalandhry', language: 'Urdu', author: '' },
  { id: 'tr.diyanet', name: 'Diyanet İşleri', language: 'Turkish', author: '' },
  { id: 'ms.basmeih', name: 'Abdullah Muhammad Basmeih', language: 'Malay', author: '' },
  { id: 'id.indonesian', name: 'Indonesian Ministry', language: 'Indonesian', author: '' },
  { id: 'bn.bengali', name: 'Taqi Usmani', language: 'Bengali', author: '' },
  { id: 'hi.hindi', name: 'Farooq Khan', language: 'Hindi', author: '' },
  // European
  { id: 'fr.hamidullah', name: 'Hamidullah', language: 'French', author: '' },
  { id: 'es.bornez', name: 'Bornez', language: 'Spanish', author: '' },
  { id: 'de.aburida', name: 'Abu Rida', language: 'German', author: '' },
  { id: 'it.piccardo', name: 'Piccardo', language: 'Italian', author: '' },
  { id: 'ru.kuliev', name: 'Kuliev', language: 'Russian', author: 'Elmir Kuliev' },
  { id: 'sv.bernstrom', name: 'Bernström', language: 'Swedish', author: 'Knut Bernström' },
  // African
  { id: 'am.sadiq', name: 'Sadiq', language: 'Amharic', author: '' },
  { id: 'ha.gumi', name: 'Gumi', language: 'Hausa', author: '' },
];

export const wordByWordOptions = [
  { id: 'en.word', name: 'English', language: 'English' },
  { id: 'ur.jalandhry', name: 'Urdu', language: 'Urdu' },
  { id: 'tr.diyanet', name: 'Turkish', language: 'Turkish' },
  { id: 'fr.hamidullah', name: 'French', language: 'French' },
  { id: 'id.indonesian', name: 'Indonesian', language: 'Indonesian' },
  { id: 'az.musayev', name: 'Azerbaijani (Musayev)', language: 'Azerbaijani' },
  { id: 'az.mammadaliyev', name: 'Azerbaijani (Məmmədəliyev)', language: 'Azerbaijani' },
];

export const COLLECTION_COLORS = [
  '#059669', '#0284c7', '#7c3aed', '#dc2626', '#d97706',
  '#db2777', '#4f46e5', '#0891b2', '#65a30d', '#9333ea',
];

export function getSurahByNumber(num: number) {
  return surahs.find(s => s.number === num);
}

export function getSurahName(num: number, lang: 'ar' | 'en' = 'ar'): string {
  const surah = getSurahByNumber(num);
  return surah ? (lang === 'ar' ? surah.name : surah.englishName) : '';
}

export function toArabicNumerals(num: number): string {
  const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return num.toString().split('').map(d => arabicDigits[parseInt(d)]).join('');
}

export function getLangFlag(lang: string): string {
  const flags: Record<string, string> = {
    English: '🇬🇧', Azerbaijani: '🇦🇿', Urdu: '🇵🇰',
    Turkish: '🇹🇷', Malay: '🇲🇾', Indonesian: '🇮🇩', Bengali: '🇧🇩',
    Hindi: '🇮🇳', French: '🇫🇷', Spanish: '🇪🇸', German: '🇩🇪',
    Italian: '🇮🇹', Russian: '🇷🇺', Swedish: '🇸🇪', Amharic: '🇪🇹', Hausa: '🇳🇬',
  };
  return flags[lang] || '🌐';
}

export function getJuzForVerse(surahNumber: number, ayahNumber: number): number {
  for (const juz of juzData) {
    if (juz.number === 30) continue;
    const { ayahEnd, ayahStart } = juz;
    if (surahNumber > ayahStart.surah && surahNumber < ayahEnd.surah) return juz.number;
    if (surahNumber === ayahStart.surah && ayahNumber >= ayahStart.ayah) {
      if (surahNumber < ayahEnd.surah || (surahNumber === ayahEnd.surah && ayahNumber <= ayahEnd.ayah)) {
        return juz.number;
      }
    }
  }
  return 30;
}