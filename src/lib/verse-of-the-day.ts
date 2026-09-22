// Smart Verse of the Day — Holiday-aware + Random fallback
// If today is an Islamic holiday, show a compatible ayah.
// Otherwise, show a random inspiring ayah (seeded by date for consistency within a day).

import { gregorianToHijri } from './hijri-date';

export interface DailyVerse {
  surah: number;
  ayah: number;
  text: string;
  arabic: string;
  name: string;
  occasion?: string; // e.g. "Eid al-Fitr"
  occasionEmoji?: string;
}

// ─── Holiday-specific verses (keyed by "hijriMonth-hijriDay") ──────────────

const HOLIDAY_VERSES: Record<string, DailyVerse[]> = {
  // Islamic New Year — new beginnings
  '1-1': [
    { surah: 1, ayah: 1, text: "In the name of Allah, the Most Gracious, the Most Merciful.", arabic: "بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ", name: "Al-Fatihah 1:1", occasion: "Islamic New Year", occasionEmoji: "🌙" },
    { surah: 1, ayah: 2, text: "All praise is due to Allah, Lord of the worlds.", arabic: "ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَـٰلَمِينَ", name: "Al-Fatihah 1:2", occasion: "Islamic New Year", occasionEmoji: "🌙" },
  ],

  // Day of Tasu'a (eve of Ashura)
  '1-9': [
    { surah: 2, ayah: 155, text: "We will test you with something of fear and hunger and a loss of wealth and lives and fruits, but give good tidings to the patient.", arabic: "وَلَنَبْلُوَنَّكُم بِشَىْءٍ مِّنَ ٱلْخَوْفِ وَٱلْجُوعِ وَنَقْصٍ مِّنَ ٱلْأَمْوَٱلِ وَٱلْأَنفُسِ وَٱلثَّمَرَٰتِ", name: "Al-Baqarah 2:155", occasion: "Day of Tasu'a", occasionEmoji: "📿" },
  ],

  // Day of Ashura — patience, sacrifice
  '1-10': [
    { surah: 2, ayah: 153, text: "Indeed, Allah is with the patient.", arabic: "إِنَّ ٱللَّهَ مَعَ ٱلصَّـٰبِرِينَ", name: "Al-Baqarah 2:153", occasion: "Day of Ashura", occasionEmoji: "🖤" },
    { surah: 2, ayah: 286, text: "Allah does not burden a soul beyond that it can bear.", arabic: "لَا يُكَلِّفُ ٱللَّهُ نَفْسًا إِلَّا وُسْعَهَا", name: "Al-Baqarah 2:286", occasion: "Day of Ashura", occasionEmoji: "🖤" },
    { surah: 94, ayah: 6, text: "Indeed, with hardship comes ease.", arabic: "إِنَّ مَعَ ٱلْعُسْرِ يُسْرًا", name: "Ash-Sharh 94:6", occasion: "Day of Ashura", occasionEmoji: "🖤" },
  ],

  // Mawlid al-Nabi — mercy, prophethood
  '3-12': [
    { surah: 21, ayah: 107, text: "And We have not sent you, [O Muhammad], except as a mercy to the worlds.", arabic: "وَمَآ أَرْسَلْنَـٰكَ إِلَّا رَحْمَةً لِّلْعَـٰلَمِينَ", name: "Al-Anbiya 21:107", occasion: "Mawlid al-Nabi", occasionEmoji: "💚" },
    { surah: 33, ayah: 21, text: "There has certainly been for you in the Messenger of Allah an excellent pattern for anyone whose hope is in Allah and the Last Day.", arabic: "لَّقَدْ كَانَ لَكُمْ فِى رَسُولِ ٱللَّهِ أُسْوَةٌ حَسَنَةٌ", name: "Al-Ahzab 33:21", occasion: "Mawlid al-Nabi", occasionEmoji: "💚" },
    { surah: 68, ayah: 4, text: "And indeed, you are of a great moral character.", arabic: "وَإِنَّكَ لَعَلَىٰ خُلُقٍ عَظِيمٍ", name: "Al-Qalam 68:4", occasion: "Mawlid al-Nabi", occasionEmoji: "💚" },
  ],

  // Isra and Mi'raj (approx 27 Rajab)
  '7-27': [
    { surah: 17, ayah: 1, text: "Glory be to the One Who took His servant by night from the Sacred Mosque to the Farthest Mosque, whose surroundings We have blessed.", arabic: "سُبْحَـٰنَ ٱلَّذِى أَسْرَىٰ بِعَبْدِهِ لَيْلًا مِّنَ ٱلْمَسْجِدِ ٱلْحَرَامِ إِلَى ٱلْمَسْجِدِ ٱلْأَقْصَى", name: "Al-Isra 17:1", occasion: "Isra and Mi'raj", occasionEmoji: "✨" },
    { surah: 53, ayah: 18, text: "Indeed, he saw of the greatest signs of his Lord.", arabic: "لَقَدْ رَأَىٰ مِنْ ءَايَـٰتِ رَبِّهِ ٱلْكُبْرَىٰ", name: "An-Najm 53:18", occasion: "Isra and Mi'raj", occasionEmoji: "✨" },
  ],

  // Start of Rajab — sacred month
  '7-1': [
    { surah: 9, ayah: 18, text: "The mosques of Allah are only to be maintained by those who believe in Allah and the Last Day.", arabic: "إِنَّمَا يَعْمُرُ مَسَـٰجِدَ ٱللَّهِ مَنْ ءَامَنَ بِٱللَّهِ وَٱلْيَوْمِ ٱلْـَٔاخِرِ", name: "At-Tawbah 9:18", occasion: "Sacred Month of Rajab", occasionEmoji: "🕌" },
  ],

  // Start of Sha'ban — preparation
  '8-1': [
    { surah: 2, ayah: 183, text: "O you who have believed, fasting is prescribed for you as it was prescribed for those before you, that you may become righteous.", arabic: "يَـٰٓأَيُّهَا ٱلَّذِينَ ءَامَنُوا۟ كُتِبَ عَلَيْكُمُ ٱلصِّيَامُ كَمَا كُتِبَ عَلَى ٱلَّذِينَ مِن قَبْلِكُمْ", name: "Al-Baqarah 2:183", occasion: "Start of Sha'ban", occasionEmoji: "🌙" },
  ],

  // Shab-e-Barat — forgiveness
  '8-15': [
    { surah: 39, ayah: 53, text: "Say, 'O My servants who have transgressed against themselves, do not despair of the mercy of Allah. Indeed, Allah forgives all sins.'", arabic: "قُلْ يَـٰعِبَادِىَ ٱلَّذِينَ أَسْرَفُوا۟ عَلَىٰٓ أَنفُسِهِمْ لَا تَقْنَطُوا۟ مِن رَّحْمَةِ ٱللَّهِ", name: "Az-Zumar 39:53", occasion: "Shab-e-Barat", occasionEmoji: "🌙" },
    { surah: 3, ayah: 135, text: "And those who, when they commit an immorality or wrong themselves, remember Allah and seek forgiveness for their sins — and who can forgive sins except Allah?", arabic: "وَٱلَّذِينَ إِذَا فَعَلُوا۟ فَـٰحِشَةً أَوْ ظَلَمُوٓا۟ أَنفُسَهُمْ ذَكَرُوا۟ ٱللَّهَ فَٱسْتَغْفَرُوا۟ لِذُنُوبِهِمْ", name: "Aal-Imran 3:135", occasion: "Shab-e-Barat", occasionEmoji: "🌙" },
  ],

  // Start of Ramadan
  '9-1': [
    { surah: 2, ayah: 185, text: "The month of Ramadan in which the Quran was revealed, a guidance for the people and clear proofs of guidance and criterion.", arabic: "شَهْرُ رَمَضَانَ ٱلَّذِىٓ أُنزِلَ فِيهِ ٱلْقُرْءَانُ هُدًى لِّلنَّاسِ", name: "Al-Baqarah 2:185", occasion: "Start of Ramadan", occasionEmoji: "🌙" },
  ],

  // Ramadan middle (day 15)
  '9-15': [
    { surah: 2, ayah: 152, text: "So remember Me; I will remember you. And be grateful to Me and do not deny Me.", arabic: "فَٱذْكُرُونِىٓ أَذْكُرْكُمْ وَٱشْكُرُوا۟ لِى وَلَا تَكْفُرُونِ", name: "Al-Baqarah 2:152", occasion: "Ramadan", occasionEmoji: "🌙" },
  ],

  // Laylat al-Qadr
  '9-27': [
    { surah: 97, ayah: 1, text: "Indeed, We sent the Quran down during the Night of Decree.", arabic: "إِنَّآ أَنزَلْنَـٰهُ فِى لَيْلَةِ ٱلْقَدْرِ", name: "Al-Qadr 97:1", occasion: "Laylat al-Qadr", occasionEmoji: "🌟" },
    { surah: 44, ayah: 3, text: "Indeed, We sent it down on a blessed night. Indeed, We were to warn [mankind].", arabic: "إِنَّآ أَنزَلْنَـٰهُ فِى لَيْلَةٍ مُّبَـٰرَكَةٍ", name: "Ad-Dukhan 44:3", occasion: "Laylat al-Qadr", occasionEmoji: "🌟" },
  ],

  // Eid al-Fitr
  '10-1': [
    { surah: 108, ayah: 1, text: "Indeed, We have granted you, [O Muhammad], al-Kauthar.", arabic: "إِنَّآ أَعْطَيْنَـٰكَ ٱلْكَوْثَرَ", name: "Al-Kauthar 108:1", occasion: "Eid al-Fitr", occasionEmoji: "🎉" },
    { surah: 2, ayah: 187, text: "Allah intends for you ease and does not intend for you hardship.", arabic: "يُرِيدُ ٱللَّهُ بِكُمُ ٱلْيُسْرَ وَلَا يُرِيدُ بِكُمُ ٱلْعُسْرَ", name: "Al-Baqarah 2:187", occasion: "Eid al-Fitr", occasionEmoji: "🎉" },
  ],
  '10-2': [
    { surah: 108, ayah: 2, text: "So pray to your Lord and sacrifice.", arabic: "فَصَلِّ لِرَبِّكَ وَٱنْحَرْ", name: "Al-Kauthar 108:2", occasion: "Eid al-Fitr", occasionEmoji: "🎉" },
  ],
  '10-3': [
    { surah: 108, ayah: 3, text: "Indeed, your enemy is the one cut off.", arabic: "إِنَّ شَانِئَكَ هُوَ ٱلْأَبْتَرُ", name: "Al-Kauthar 108:3", occasion: "Eid al-Fitr", occasionEmoji: "🎉" },
  ],

  // Day of Arafah
  '12-8': [
    { surah: 5, ayah: 3, text: "This day I have perfected for you your religion and completed My favor upon you and have approved for you Islam as religion.", arabic: "ٱلْيَوْمَ أَكْمَلْتُ لَكُمْ دِينَكُمْ وَأَتْمَمْتُ عَلَيْكُمْ نِعْمَتِى وَرَضِيتُ لَكُمُ ٱلْإِسْلَـٰمَ دِينًا", name: "Al-Ma'idah 5:3", occasion: "Day of Arafah", occasionEmoji: "🕋" },
    { surah: 22, ayah: 37, text: "Their meat will not reach Allah, nor will their blood, but what reaches Him is piety from you.", arabic: "لَن يَنَالَ ٱللَّهَ لُحُومُهَا وَلَا دِمَآؤُهَا وَلَـٰكِن يَنَالُهُ ٱلتَّقْوَىٰ مِنكُمْ", name: "Al-Hajj 22:37", occasion: "Day of Arafah", occasionEmoji: "🕋" },
  ],

  // Eid al-Adha
  '12-9': [
    { surah: 22, ayah: 36, text: "And the camels and cattle We have appointed for you as among the symbols of Allah; for you therein is good.", arabic: "وَٱلْبُدْنَ جَعَلْنَـٰهَا لَكُم مِّن شَعَـٰٓئِرِ ٱللَّهِ", name: "Al-Hajj 22:36", occasion: "Eid al-Adha", occasionEmoji: "🕌" },
    { surah: 108, ayah: 2, text: "So pray to your Lord and sacrifice.", arabic: "فَصَلِّ لِرَبِّكَ وَٱنْحَرْ", name: "Al-Kauthar 108:2", occasion: "Eid al-Adha", occasionEmoji: "🕌" },
  ],
  '12-10': [
    { surah: 2, ayah: 196, text: "And complete the Hajj and Umrah for Allah.", arabic: "وَأَتِمُّوا۟ ٱلْحَجَّ وَٱلْعُمْرَةَ لِلَّهِ", name: "Al-Baqarah 2:196", occasion: "Eid al-Adha", occasionEmoji: "🕌" },
  ],
  '12-11': [
    { surah: 2, ayah: 158, text: "Indeed, as-Safa and al-Marwah are among the symbols of Allah.", arabic: "إِنَّ ٱلصَّفَا وَٱلْمَرْوَةَ مِن شَعَـٰٓئِرِ ٱللَّهِ", name: "Al-Baqarah 2:158", occasion: "Eid al-Adha", occasionEmoji: "🕌" },
  ],
  '12-12': [
    { surah: 22, ayah: 28, text: "That they may witness benefits for themselves and mention the name of Allah on known days.", arabic: "لِيَشْهَدُوا۟ مَنَـٰفِعَ لَهُمْ وَيَذْكُرُوا۟ ٱسْمَ ٱللَّهِ", name: "Al-Hajj 22:28", occasion: "Eid al-Adha", occasionEmoji: "🕌" },
  ],

  // General Ramadan days (9-2 through 9-29) — pick from Ramadan-themed verses
  '9-2': [
    { surah: 2, ayah: 183, text: "O you who have believed, fasting is prescribed for you as it was prescribed for those before you.", arabic: "يَـٰٓأَيُّهَا ٱلَّذِينَ ءَامَنُوا۟ كُتِبَ عَلَيْكُمُ ٱلصِّيَامُ", name: "Al-Baqarah 2:183", occasion: "Ramadan", occasionEmoji: "🌙" },
  ],
  '9-10': [
    { surah: 73, ayah: 20, text: "So recite what is easy from the Quran. Indeed, your Lord knows that you stand for prayer nearly two-thirds of the night.", arabic: "فَٱقْرَأُوا۟ مَا تَيَسَّرَ مِنَ ٱلْقُرْءَانِ", name: "Al-Muzzammil 73:20", occasion: "Ramadan", occasionEmoji: "🌙" },
  ],
  '9-20': [
    { surah: 2, ayah: 187, text: "Allah intends for you ease and does not intend for you hardship.", arabic: "يُرِيدُ ٱللَّهُ بِكُمُ ٱلْيُسْرَ وَلَا يُرِيدُ بِكُمُ ٱلْعُسْرَ", name: "Al-Baqarah 2:187", occasion: "Ramadan", occasionEmoji: "🌙" },
  ],
  '9-29': [
    { surah: 2, ayah: 185, text: "And when My servants ask you concerning Me, indeed I am near.", arabic: "وَإِذَا سَأَلَكَ عِبَادِى عَنِّى فَإِنِّى قَرِيبٌ", name: "Al-Baqarah 2:186", occasion: "Last Day of Ramadan", occasionEmoji: "🌙" },
  ],
};

// ─── Friday special verse ───────────────────────────────────────────────────

const FRIDAY_VERSES: DailyVerse[] = [
  { surah: 62, ayah: 9, text: "O you who have believed, when the call to prayer is made on the day of Jumu'ah, then proceed to the remembrance of Allah.", arabic: "يَـٰٓأَيُّهَا ٱلَّذِينَ ءَامَنُوٓا۟ إِذَا نُودِىَ لِلصَّلَوٰةِ مِن يَوْمِ ٱلْجُمُعَةِ فَٱسْعَوْا۟ إِلَىٰ ذِكْرِ ٱللَّهِ", name: "Al-Jumu'ah 62:9", occasion: "Jumu'ah", occasionEmoji: "🕌" },
  { surah: 62, ayah: 10, text: "Then when the prayer has been concluded, disperse within the land and seek from the bounty of Allah, and remember Allah often.", arabic: "فَإِذَا قُضِيَتِ ٱلصَّلَوٰةُ فَٱنتَشِرُوا۟ فِى ٱلْأَرْضِ وَٱبْتَغُوا۟ مِن فَضْلِ ٱللَّهِ", name: "Al-Jumu'ah 62:10", occasion: "Jumu'ah", occasionEmoji: "🕌" },
];

// ─── Random verse pool (for non-holiday days) ──────────────────────────────

const RANDOM_VERSES: DailyVerse[] = [
  { surah: 2, ayah: 255, text: "Allah! There is no deity except Him, the Ever-Living, the Sustainer of existence.", arabic: "ٱللَّهُ لَآ إِلَـٰهَ إِلَّا هُوَ ٱلْحَىُّ ٱلْقَيُّومُ", name: "Ayatul Kursi — Al-Baqarah 2:255" },
  { surah: 36, ayah: 1, text: "Ya Sin. By the wise Quran.", arabic: "يسٓ ۚ وَٱلْقُرْءَانِ ٱلْحَكِيمِ", name: "Ya Sin — Surah 36:1" },
  { surah: 67, ayah: 1, text: "Blessed is He in whose hand is dominion, and He is over all things competent.", arabic: "تَبَارَكَ ٱلَّذِى بِيَدِهِ ٱلْمُلْكُ وَهُوَ عَلَىٰ كُلِّ شَىْءٍ قَدِيرٌ", name: "Al-Mulk — Surah 67:1" },
  { surah: 112, ayah: 1, text: "Say, 'He is Allah, the One.'", arabic: "قُلْ هُوَ ٱللَّهُ أَحَدٌ", name: "Al-Ikhlas — Surah 112:1" },
  { surah: 55, ayah: 13, text: "So which of the favors of your Lord would you deny?", arabic: "فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ", name: "Ar-Rahman — Surah 55:13" },
  { surah: 94, ayah: 6, text: "Indeed, with hardship comes ease.", arabic: "إِنَّ مَعَ ٱلْعُسْرِ يُسْرًا", name: "Ash-Sharh — Surah 94:6" },
  { surah: 2, ayah: 286, text: "Allah does not burden a soul beyond that it can bear.", arabic: "لَا يُكَلِّفُ ٱللَّهُ نَفْسًا إِلَّا وُسْعَهَا", name: "Al-Baqarah — Surah 2:286" },
  { surah: 14, ayah: 7, text: "If you are grateful, I will surely increase you in favor.", arabic: "لَئِن شَكَرْتُمْ لَأَزِيدَنَّكُمْ", name: "Ibrahim — Surah 14:7" },
  { surah: 3, ayah: 139, text: "Do not weaken and do not grieve, for you will be superior if you are believers.", arabic: "وَلَا تَهِنُوا۟ وَلَا تَحْزَنُوا۟ وَأَنتُمُ ٱلْأَعْلَوْنَ إِن كُنتُم مُّؤْمِنِينَ", name: "Aal-Imran — Surah 3:139" },
  { surah: 29, ayah: 69, text: "And those who strive for Us — We will surely guide them to Our ways.", arabic: "وَٱلَّذِينَ جَـٰهَدُوا۟ فِينَا لَنَهْدِيَنَّهُمْ سُبُلَنَا", name: "Al-Ankabut — Surah 29:69" },
  { surah: 13, ayah: 28, text: "Indeed, in the remembrance of Allah do hearts find rest.", arabic: "أَلَا بِذِكْرِ ٱللَّهِ تَطْمَئِنُّ ٱلْقُلُوبُ", name: "Ar-Ra'd — Surah 13:28" },
  { surah: 40, ayah: 44, text: "And rely upon the Ever-Living who does not die.", arabic: "وَتَوَكَّلْ عَلَى ٱلْحَىِّ ٱلَّذِى لَا يَمُوتُ", name: "Ghafir — Surah 40:44" },
  { surah: 65, ayah: 3, text: "And whoever relies upon Allah — then He is sufficient for him.", arabic: "وَمَن يَتَوَكَّلْ عَلَى ٱللَّهِ فَهُوَ حَسْبُهُ", name: "At-Talaq — Surah 65:3" },
  { surah: 2, ayah: 152, text: "So remember Me; I will remember you.", arabic: "فَٱذْكُرُونِىٓ أَذْكُرْكُمْ", name: "Al-Baqarah — Surah 2:152" },
  { surah: 39, ayah: 53, text: "Do not despair of the mercy of Allah. Indeed, Allah forgives all sins.", arabic: "لَا تَقْنَطُوا۟ مِن رَّحْمَةِ ٱللَّهِ", name: "Az-Zumar — Surah 39:53" },
  { surah: 3, ayah: 173, text: "That is only Satan who frightens his allies. So fear them not, but fear Me, if you are believers.", arabic: "إِنَّمَا ذَٰلِكُمُ ٱلشَّيْطَـٰنُ يُخَوِّفُ أَوْلِيَآءَهُۥ", name: "Aal-Imran — Surah 3:173" },
  { surah: 28, ayah: 77, text: "And do good as Allah has done good to you.", arabic: "وَأَحْسِنُوا۟ كَمَآ أَحْسَنَ ٱللَّهُ إِلَيْكُمْ", name: "Al-Qasas — Surah 28:77" },
  { surah: 16, ayah: 128, text: "Indeed, Allah is with those who fear Him and those who are doers of good.", arabic: "إِنَّ ٱللَّهَ مَعَ ٱلَّذِينَ ٱتَّقَوْا۟ وَٱلَّذِينَ هُم مُّحْسِنُونَ", name: "An-Nahl — Surah 16:128" },
  { surah: 24, ayah: 35, text: "Allah is the Light of the heavens and the earth.", arabic: "ٱللَّهُ نُورُ ٱلسَّمَـٰوَٰتِ وَٱلْأَرْضِ", name: "An-Nur — Surah 24:35" },
  { surah: 20, ayah: 114, text: "My Lord, increase me in knowledge.", arabic: "رَبِّ زِدْنِى عِلْمًا", name: "Ta-Ha — Surah 20:114" },
  { surah: 27, ayah: 19, text: "My Lord, forgive me and grant me a kingdom not fit for anyone after me.", arabic: "رَبِّ ٱغْفِرْ لِى وَهَبْ لِى مُلْكًا لَّا يَنۢبَغِى لِأَحَدٍ مِّنۢ بَعْدِى", name: "An-Naml — Surah 27:19" },
  { surah: 10, ayah: 58, text: "Say, 'In the bounty of Allah and in His mercy — in that let them rejoice.'", arabic: "قُلْ بِفَضْلِ ٱللَّهِ وَبِرَحْمَتِهِ فَبِذَٰلِكَ فَلْيَفْرَحُوا۟", name: "Yunus — Surah 10:58" },
  { surah: 2, ayah: 216, text: "But perhaps you hate a thing and it is good for you; and perhaps you love a thing and it is bad for you. And Allah knows, while you know not.", arabic: "وَعَسَىٰٓ أَن تَكْرَهُوا۟ شَيْئًا وَهُوَ خَيْرٌ لَّكُمْ وَعَسَىٰٓ أَن تُحِبُّوا۟ شَيْئًا وَهُوَ شَرٌّ لَّكُمْ", name: "Al-Baqarah — Surah 2:216" },
  { surah: 33, ayah: 3, text: "And rely upon Allah; and sufficient is Allah as Disposer of affairs.", arabic: "وَتَوَكَّلْ عَلَى ٱللَّهِ ۚ وَكَفَىٰ بِٱللَّهِ وَكِيلًا", name: "Al-Ahzab — Surah 33:3" },
  { surah: 7, ayah: 156, text: "And My mercy encompasses all things.", arabic: "وَرَحْمَتِى وَسِعَتْ كُلَّ شَىْءٍ", name: "Al-A'raf — Surah 7:156" },
  { surah: 90, ayah: 4, text: "Indeed, mankind was created anxious.", arabic: "لَقَدْ خَلَقْنَا ٱلْإِنسَـٰنَ فِى كَبَدٍ", name: "Al-Balad — Surah 90:4" },
  { surah: 93, ayah: 5, text: "And your Lord is going to give you, and you will be satisfied.", arabic: "وَلَسَوْفَ يُعْطِيكَ رَبُّكَ فَتَرْضَىٰٓ", name: "Ad-Duha — Surah 93:5" },
  { surah: 41, ayah: 30, text: "Indeed, those who say, 'Our Lord is Allah' and then remain steadfast — the angels will descend upon them.", arabic: "إِنَّ ٱلَّذِينَ قَالُوا۟ رَبُّنَا ٱللَّهُ ثُمَّ ٱسْتَقَـٰمُوا۟", name: "Fussilat — Surah 41:30" },
  { surah: 57, ayah: 20, text: "Know that the life of this world is but amusement and diversion and an adornment.", arabic: "ٱعْلَمُوٓا۟ أَنَّمَا ٱلْحَيَوٰةُ ٱلدُّنْيَا لَعِبٌ وَلَهْوٌ", name: "Al-Hadid — Surah 57:20" },
  { surah: 2, ayah: 257, text: "Allah is the ally of those who believe. He brings them out from darknesses into the light.", arabic: "ٱللَّهُ وَلِىُّ ٱلَّذِينَ ءَامَنُوا۟ يُخْرِجُهُم مِّنَ ٱلظُّلُمَـٰتِ إِلَى ٱلنُّورِ", name: "Al-Baqarah — Surah 2:257" },
];

// ─── Simple seeded random (deterministic per day) ──────────────────────────

function seededRandom(seed: number): number {
  let x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

// ─── Main function ──────────────────────────────────────────────────────────

/**
 * Deterministic daily selection — which pool to read and which index to take.
 * Phase C4: shared by the static pool and the DB-backed `/api/verse-of-the-day`
 * endpoint so both always agree on today's verse.
 */
export function getVerseSelection(date?: Date): { key: string; index: number } {
  const today = date || new Date();
  const seed = today.getFullYear() * 10000 + (today.getMonth() + 1) * 100 + today.getDate();

  // 1. Friday
  if (today.getDay() === 5) {
    return { key: 'friday', index: Math.floor(seededRandom(seed) * FRIDAY_VERSES.length) };
  }

  // 2. Islamic holiday (key = "hijriMonth-hijriDay")
  const hijri = gregorianToHijri(today);
  const holidayKey = `${hijri.month}-${hijri.day}`;
  const holidayVerses = HOLIDAY_VERSES[holidayKey];
  if (holidayVerses && holidayVerses.length > 0) {
    return { key: holidayKey, index: Math.floor(seededRandom(seed) * holidayVerses.length) };
  }

  // 3. Daily pool
  return { key: 'daily', index: Math.floor(seededRandom(seed) * RANDOM_VERSES.length) };
}

export function getVerseOfTheDay(date?: Date): DailyVerse {
  const { key, index } = getVerseSelection(date);
  const pool =
    key === 'friday' ? FRIDAY_VERSES
    : key === 'daily' ? RANDOM_VERSES
    : HOLIDAY_VERSES[key] || RANDOM_VERSES;
  return pool[index % pool.length];
}

// Get today's Islamic occasion name (if any)
export function getTodayOccasion(date?: Date): { name: string; emoji: string } | null {
  const today = date || new Date();
  const hijri = gregorianToHijri(today);
  const holidayKey = `${hijri.month}-${hijri.day}`;
  const verses = HOLIDAY_VERSES[holidayKey];

  if (verses && verses.length > 0) {
    return { name: verses[0].occasion || '', emoji: verses[0].occasionEmoji || '🌙' };
  }

  if (today.getDay() === 5) {
    return { name: 'Jumu\'ah', emoji: '🕌' };
  }

  return null;
}

// ─── Server-side seed access (Phase C4) ─────────────────────────────────────
// Exposed so the DB seeder can upsert the whole pool into the VerseOfTheDay
// table without duplicating data. Read-only intent; treat as frozen.
export const VERSE_POOLS = {
  holiday: HOLIDAY_VERSES,
  friday: FRIDAY_VERSES,
  daily: RANDOM_VERSES,
} as const;