export interface SurahDetailedInfo {
  number: number;
  rukus: number;
  words: number;
  letters: number;
  period: string;
  themeSummary: string;
  keyTopics: string[];
  context: string;
}

export const surahInfoData: Record<number, SurahDetailedInfo> = {
  1: {
    number: 1,
    rukus: 1,
    words: 29,
    letters: 139,
    period: "Early Meccan",
    themeSummary:
      "The Opening — the introduction to the Quran and the essence of its message.",
    keyTopics: ["Praise of Allah", "Tawheed (Oneness)", "Worship", "Guidance"],
    context:
      "Known as Umm al-Quran (Mother of the Quran). It is the most recited surah, required in every prayer.",
  },
  2: {
    number: 2,
    rukus: 40,
    words: 6140,
    letters: 25620,
    period: "Medinan",
    themeSummary:
      "The Cow — the longest surah covering many aspects of life.",
    keyTopics: [
      "Tawheed",
      "Prophethood",
      "Law",
      "Fasting",
      "Hajj",
      "Jihad",
      "Interest (Riba)",
      "Inheritance",
    ],
    context:
      "Revealed over 9 years. Contains Ayatul Kursi (verse 255) and the last two verses as a protection.",
  },
  3: {
    number: 3,
    rukus: 20,
    words: 3501,
    letters: 14888,
    period: "Medinan",
    themeSummary:
      "Family of Imran — faith and submission.",
    keyTopics: ["Tawheed", "Jesus and Mary", "Battle of Uhud", "Unity of Muslims"],
    context:
      "Named after Imran's family. Covers Christian-Muslim theological dialogue.",
  },
  4: {
    number: 4,
    rukus: 24,
    words: 3764,
    letters: 16204,
    period: "Medinan",
    themeSummary:
      "The Women — social justice and rights.",
    keyTopics: [
      "Women's rights",
      "Orphans",
      "Inheritance",
      "Marriage",
      "Hypocrisy",
    ],
    context:
      "Revealed after Battle of Uhud. Establishes rights of women and orphans.",
  },
  5: {
    number: 5,
    rukus: 16,
    words: 2837,
    letters: 12178,
    period: "Medinan",
    themeSummary:
      "The Table Spread — the final major surah.",
    keyTopics: [
      "Dietary laws",
      "Justice",
      "Jesus's mission",
      "Covenant",
      "Treaty of Hudaybiyyah",
    ],
    context: "Among the last complete surahs revealed.",
  },
  6: {
    number: 6,
    rukus: 20,
    words: 3056,
    letters: 12868,
    period: "Early Meccan",
    themeSummary:
      "The Cattle — Tawheed as the foundation of faith.",
    keyTopics: [
      "Tawheed",
      "Prophethood",
      "Resurrection",
      "Polytheism",
      "Signs in nature",
    ],
    context:
      "Early Meccan period. Named after the cattle mentioned in verse 136-139.",
  },
  7: {
    number: 7,
    rukus: 39,
    words: 3343,
    letters: 14134,
    period: "Meccan",
    themeSummary:
      "The Heights — stories of the prophets and moral lessons.",
    keyTopics: [
      "Adam and Eve",
      "Noah",
      "Hud",
      "Salih",
      "Lut",
      "Shu'ayb",
      "Moses",
    ],
    context:
      "Contains detailed prophet stories emphasizing moral lessons.",
  },
  8: {
    number: 8,
    rukus: 10,
    words: 1241,
    letters: 5258,
    period: "Medinan",
    themeSummary:
      "The Spoils of War — the Battle of Badr.",
    keyTopics: ["Badr battle", "Victory", "Faith in adversity", "Booty laws"],
    context:
      "Revealed after Battle of Badr, the first major battle of Islam.",
  },
  9: {
    number: 9,
    rukus: 16,
    words: 2551,
    letters: 10858,
    period: "Medinan",
    themeSummary:
      "The Repentance — the only surah without Bismillah.",
    keyTopics: [
      "Repentance",
      "Hypocrisy",
      "Treaty-breaking",
      "Jihad",
      "Pagans",
    ],
    context:
      "Only surah without Bismillah. Deals with aftermath of conquest of Makkah.",
  },
  10: {
    number: 10,
    rukus: 11,
    words: 1839,
    letters: 7670,
    period: "Meccan",
    themeSummary:
      "Jonah — faith through signs in creation and revelation.",
    keyTopics: [
      "Tawheed",
      "Prophethood",
      "Signs in nature",
      "Story of Jonah",
    ],
    context:
      "Early Meccan period. Emphasizes that the Quran confirms previous scriptures.",
  },
  11: {
    number: 11,
    rukus: 10,
    words: 1947,
    letters: 8153,
    period: "Meccan",
    themeSummary:
      "Hud — stories of prophets and the virtue of patience.",
    keyTopics: [
      "Noah",
      "Hud",
      "Salih",
      "Ibrahim",
      "Lut",
      "Shu'ayb",
      "Moses",
    ],
    context:
      "Named after Prophet Hud. Shows pattern of prophets facing rejection.",
  },
  12: {
    number: 12,
    rukus: 12,
    words: 1803,
    letters: 7530,
    period: "Meccan",
    themeSummary:
      "Joseph — the best of stories.",
    keyTopics: ["Dreams", "Patience", "Trust in Allah", "Forgiveness", "Family"],
    context:
      'Called "Ahsan al-Qasas" (Best of Stories). Revealed during Year of Sorrow.',
  },
  13: {
    number: 13,
    rukus: 6,
    words: 853,
    letters: 3581,
    period: "Medinan",
    themeSummary:
      "The Thunder — revelation and the foundations of faith.",
    keyTopics: ["Tawheed", "Revelation", "Signs in nature", "Accountability"],
    context:
      "Named after the thunder as a sign of Allah's power.",
  },
  14: {
    number: 14,
    rukus: 6,
    words: 830,
    letters: 3475,
    period: "Meccan",
    themeSummary:
      "Abraham — faith, gratitude, and the prayer of Ibrahim.",
    keyTopics: [
      "Ibrahim's dua",
      "Gratitude",
      "Tawheed",
      "Prophethood",
      "Day of Judgment",
    ],
    context:
      "Named after Prophet Ibrahim and his famous prayer.",
  },
  15: {
    number: 15,
    rukus: 6,
    words: 903,
    letters: 3798,
    period: "Meccan",
    themeSummary:
      "The Rocky Tract — Quran preservation and warnings.",
    keyTopics: [
      "Tawheed",
      "Resurrection",
      "Prophet stories",
      "Quran preservation",
      "Angels",
    ],
    context: "Contains warning against arrogance and denial.",
  },
  16: {
    number: 16,
    rukus: 16,
    words: 1844,
    letters: 7768,
    period: "Meccan",
    themeSummary:
      "The Bee — Allah's blessings in creation.",
    keyTopics: [
      "Signs in creation",
      "Bees",
      "Cattle",
      "Mountains",
      "Guidance",
      "Polytheism",
    ],
    context:
      "Named after the bee as a sign of Allah's intricate creation.",
  },
  17: {
    number: 17,
    rukus: 12,
    words: 1558,
    letters: 6548,
    period: "Meccan",
    themeSummary:
      "The Night Journey — Isra and Mi'raj.",
    keyTopics: [
      "Night Journey",
      "Ten Commandments",
      "Moses",
      "Jesus",
      "Resurrection",
    ],
    context:
      "Refers to Prophet's night journey to Jerusalem and ascension.",
  },
  18: {
    number: 18,
    rukus: 12,
    words: 1583,
    letters: 6653,
    period: "Meccan",
    themeSummary:
      "The Cave — four powerful stories of faith.",
    keyTopics: [
      "People of the Cave",
      "Moses and Khidr",
      "Dhul-Qarnayn",
      "Parables",
    ],
    context:
      "Recommended to recite on Fridays. Contains four powerful stories.",
  },
  19: {
    number: 19,
    rukus: 6,
    words: 982,
    letters: 4096,
    period: "Meccan",
    themeSummary:
      "Mary — the story of Jesus and Mary.",
    keyTopics: ["Maryam", "Jesus's birth", "Ibrahim", "Prophethood", "Mercy"],
    context:
      "Named after Maryam, the only woman named in Quran. Shows high status of Jesus and Mary.",
  },
  20: {
    number: 20,
    rukus: 8,
    words: 1353,
    letters: 5664,
    period: "Meccan",
    themeSummary:
      "Ta-Ha — Moses's mission and confrontation with Pharaoh.",
    keyTopics: [
      "Moses's call",
      "Pharaoh's opposition",
      "Exodus",
      "Samiri's calf",
    ],
    context:
      "Companion Umar embraced Islam upon hearing verses from this surah.",
  },
  21: {
    number: 21,
    rukus: 7,
    words: 1179,
    letters: 4934,
    period: "Meccan",
    themeSummary:
      "The Prophets — the unity of the prophetic message.",
    keyTopics: [
      "Multiple prophets",
      "Resurrection",
      "Tawheed",
      "Day of Judgment",
    ],
    context:
      "Emphasizes that all prophets brought the same message of Tawheed.",
  },
  22: {
    number: 22,
    rukus: 10,
    words: 1292,
    letters: 5440,
    period: "Medinan",
    themeSummary:
      "The Pilgrimage — Hajj and its significance.",
    keyTopics: [
      "Hajj",
      "Tawheed",
      "Resurrection",
      "Jihad",
      "Struggle",
      "Polytheism",
    ],
    context:
      "Contains both Meccan and Medinan verses. Establishes Hajj rituals.",
  },
  23: {
    number: 23,
    rukus: 6,
    words: 1052,
    letters: 4404,
    period: "Meccan",
    themeSummary:
      "The Believers — qualities of true believers.",
    keyTopics: ["Faith", "Prayer", "Humility", "Moses", "Noah", "Resurrection"],
    context:
      "Begins with defining qualities of true believers.",
  },
  24: {
    number: 24,
    rukus: 9,
    words: 1319,
    letters: 5630,
    period: "Medinan",
    themeSummary:
      "The Light — social morality and guidance.",
    keyTopics: [
      "Punishment for slander",
      "Light verse (24:35)",
      "Modesty",
      "Marriage",
    ],
    context:
      "Revealed after the Ifk incident. Contains Ayat an-Nur (Verse of Light).",
  },
  25: {
    number: 25,
    rukus: 6,
    words: 897,
    letters: 3754,
    period: "Meccan",
    themeSummary:
      "The Criterion — truth versus falsehood.",
    keyTopics: [
      "Tawheed",
      "Prophethood",
      "Resurrection",
      "Quran as criterion",
    ],
    context:
      'Named "Al-Furqan" meaning the Criterion between truth and falsehood.',
  },
  26: {
    number: 26,
    rukus: 11,
    words: 1346,
    letters: 5664,
    period: "Meccan",
    themeSummary:
      "The Poets — prophets and their opponents.",
    keyTopics: [
      "Moses",
      "Ibrahim",
      "Noah",
      "Lut",
      "Shu'ayb",
      "Poets vs prophets",
    ],
    context:
      "Refutes claim that Prophet was merely a poet.",
  },
  27: {
    number: 27,
    rukus: 7,
    words: 1133,
    letters: 4748,
    period: "Meccan",
    themeSummary:
      "The Ant — Solomon's kingdom and divine wisdom.",
    keyTopics: [
      "Solomon",
      "Queen of Sheba",
      "Moses",
      "Tawheed",
      "Revelation",
    ],
    context:
      "Named after the ant who warned others of Solomon's army.",
  },
  28: {
    number: 28,
    rukus: 28,
    words: 1440,
    letters: 6022,
    period: "Meccan",
    themeSummary:
      "The Stories — the full story of Moses.",
    keyTopics: ["Moses's life", "Pharaoh", "Trust in Allah", "Guidance"],
    context:
      "Gives the most detailed account of Moses's life.",
  },
  29: {
    number: 29,
    rukus: 7,
    words: 978,
    letters: 4084,
    period: "Meccan",
    themeSummary:
      "The Spider — the testing of believers.",
    keyTopics: [
      "Trials of faith",
      "Tawheed",
      "Prophet stories",
      "Spider's web metaphor",
    ],
    context:
      "Named after the weak web of spider as metaphor for false gods.",
  },
  30: {
    number: 30,
    rukus: 6,
    words: 817,
    letters: 3402,
    period: "Meccan",
    themeSummary:
      "The Romans — the victory of truth.",
    keyTopics: [
      "Roman defeat and victory",
      "Signs in nature",
      "Resurrection",
      "Tawheed",
    ],
    context:
      "Predicted Roman victory over Persians, which happened.",
  },
  31: {
    number: 31,
    rukus: 4,
    words: 550,
    letters: 2284,
    period: "Meccan",
    themeSummary:
      "Luqman — wisdom and parental advice.",
    keyTopics: [
      "Wisdom",
      "Tawheed",
      "Gratitude",
      "Parental respect",
      "Humility",
    ],
    context:
      "Named after wise Luqman and his advice to his son.",
  },
  32: {
    number: 32,
    rukus: 3,
    words: 374,
    letters: 1561,
    period: "Meccan",
    themeSummary:
      "The Prostration — creation and resurrection.",
    keyTopics: ["Tawheed", "Creation", "Resurrection", "Prostration"],
    context: "Contains a verse of prostration (verse 15).",
  },
  33: {
    number: 33,
    rukus: 9,
    words: 1273,
    letters: 5363,
    period: "Medinan",
    themeSummary:
      "The Combined Forces — the Battle of the Trench.",
    keyTopics: [
      "Battle of Trench",
      "Hijab",
      "Hypocrites",
      "Prophet's status",
    ],
    context:
      "Revealed during and after Battle of the Trench (Ahzab).",
  },
  34: {
    number: 34,
    rukus: 6,
    words: 884,
    letters: 3707,
    period: "Meccan",
    themeSummary:
      "Sheba — lessons from history.",
    keyTopics: [
      "David and Solomon",
      "Queen of Sheba",
      "Tawheed",
      "Accountability",
    ],
    context: "Named after the people of Sheba.",
  },
  35: {
    number: 35,
    rukus: 5,
    words: 778,
    letters: 3256,
    period: "Meccan",
    themeSummary:
      "Originator — Allah's creative power.",
    keyTopics: ["Creation", "Angels", "Tawheed", "Guidance", "Resurrection"],
    context: 'Named "Fatir" meaning Originator/Creator.',
  },
  36: {
    number: 36,
    rukus: 5,
    words: 733,
    letters: 3060,
    period: "Meccan",
    themeSummary:
      "Ya Sin — the heart of the Quran.",
    keyTopics: ["Tawheed", "Resurrection", "Prophet stories", "Signs in nature"],
    context:
      'Called "heart of the Quran." Recommended to recite for the deceased.',
  },
  37: {
    number: 37,
    rukus: 5,
    words: 865,
    letters: 3622,
    period: "Meccan",
    themeSummary:
      "Those Ranged in Ranks — angels and the prophets.",
    keyTopics: ["Angels", "Prophets", "Ibrahim's sacrifice", "Resurrection"],
    context: "Named after the angels ranked in rows.",
  },
  38: {
    number: 38,
    rukus: 5,
    words: 729,
    letters: 3050,
    period: "Meccan",
    themeSummary:
      "The Letter Sad — patience and repentance.",
    keyTopics: [
      "David",
      "Solomon",
      "Job",
      "Ibrahim",
      "Tawheed",
      "Patience",
    ],
    context:
      "Contains the story of David's repentance and the story of Job.",
  },
  39: {
    number: 39,
    rukus: 8,
    words: 1171,
    letters: 4905,
    period: "Meccan",
    themeSummary:
      "The Troops — sincerity in worship.",
    keyTopics: [
      "Tawheed",
      "Sincerity",
      "Repentance",
      "Resurrection",
      "Signs",
    ],
    context:
      "Emphasizes sincerity and the reality of the Hereafter.",
  },
  40: {
    number: 40,
    rukus: 9,
    words: 1237,
    letters: 5172,
    period: "Meccan",
    themeSummary:
      "The Forgiver — faith and divine forgiveness.",
    keyTopics: [
      "Believer in Pharaoh's court",
      "Forgiveness",
      "Tawheed",
      "Resurrection",
    ],
    context:
      'Named "Al-Ghafir" (The Forgiver) but also known as "Al-Mu\'min."',
  },
  41: {
    number: 41,
    rukus: 6,
    words: 795,
    letters: 3327,
    period: "Meccan",
    themeSummary:
      "Explained in Detail — the Quran's clarity.",
    keyTopics: [
      "Quran",
      "Tawheed",
      "Creation",
      "Signs in nature",
      "Accountability",
    ],
    context:
      'Named for the Quran being "explained in detail."',
  },
  42: {
    number: 42,
    rukus: 5,
    words: 860,
    letters: 3577,
    period: "Meccan",
    themeSummary:
      "The Consultation — unity and patience.",
    keyTopics: [
      "Tawheed",
      "Prophethood",
      "Unity",
      "Consultation",
      "Patience",
    ],
    context:
      "Establishes the principle of consultation (Shura) in Muslim community.",
  },
  43: {
    number: 43,
    rukus: 7,
    words: 892,
    letters: 3719,
    period: "Meccan",
    themeSummary:
      "The Gold Ornaments — worldly wealth versus faith.",
    keyTopics: [
      "Worldly wealth vs faith",
      "Jesus and Mary",
      "Moses",
      "Tawheed",
    ],
    context:
      "Warns against being deceived by worldly ornaments and luxury.",
  },
  44: {
    number: 44,
    rukus: 3,
    words: 346,
    letters: 1443,
    period: "Meccan",
    themeSummary:
      "The Smoke — signs of the Day of Judgment.",
    keyTopics: ["Tawheed", "Day of Judgment", "Quran", "Signs"],
    context:
      "Named after the smoke as a sign of the Day of Judgment.",
  },
  45: {
    number: 45,
    rukus: 4,
    words: 488,
    letters: 2029,
    period: "Meccan",
    themeSummary:
      "The Crouching — accountability before Allah.",
    keyTopics: [
      "Signs in nature",
      "Tawheed",
      "Accountability",
      "Israelites",
    ],
    context:
      "Named for the posture of crouching on Judgment Day.",
  },
  46: {
    number: 46,
    rukus: 4,
    words: 645,
    letters: 2689,
    period: "Meccan",
    themeSummary:
      "The Wind-Curved Sandhills — lessons from past nations.",
    keyTopics: ["Tawheed", "People of Aad", "Quran", "Accountability"],
    context:
      "Named after the sand dunes where the people of Aad lived.",
  },
  47: {
    number: 47,
    rukus: 4,
    words: 542,
    letters: 2274,
    period: "Medinan",
    themeSummary:
      "Muhammad — fighting for faith and perseverance.",
    keyTopics: ["Jihad", "Faith", "Hypocrisy", "Reward", "Martyrdom"],
    context:
      "Named after the Prophet. Deals with rules of warfare.",
  },
  48: {
    number: 48,
    rukus: 4,
    words: 562,
    letters: 2355,
    period: "Medinan",
    themeSummary:
      "The Victory — the Treaty of Hudaybiyyah.",
    keyTopics: [
      "Treaty of Hudaybiyyah",
      "Victory",
      "Loyalty",
      "God's promise",
    ],
    context:
      'Revealed after Treaty of Hudaybiyyah, called "The Manifest Victory."',
  },
  49: {
    number: 49,
    rukus: 3,
    words: 436,
    letters: 1832,
    period: "Medinan",
    themeSummary:
      "The Rooms — Islamic social etiquette.",
    keyTopics: [
      "Verification of news",
      "Respect for Prophet",
      "Unity",
      "Brotherhood",
    ],
    context:
      "Establishes Islamic social etiquette and manners.",
  },
  50: {
    number: 50,
    rukus: 3,
    words: 373,
    letters: 1563,
    period: "Meccan",
    themeSummary:
      "The Letter Qaf — resurrection and accountability.",
    keyTopics: ["Resurrection", "Creation", "Tawheed", "Signs", "Accountability"],
    context: "Named after the Arabic letter Qaf.",
  },
  51: {
    number: 51,
    rukus: 3,
    words: 360,
    letters: 1498,
    period: "Meccan",
    themeSummary:
      "The Winnowing Winds — Allah's provisions and signs.",
    keyTopics: ["Tawheed", "Prophets", "Resurrection", "Provision", "Signs"],
    context: "Named after the winds that scatter.",
  },
  52: {
    number: 52,
    rukus: 2,
    words: 312,
    letters: 1298,
    period: "Meccan",
    themeSummary:
      "The Mount — the Day of Judgment and its terrors.",
    keyTopics: [
      "Day of Judgment",
      "Paradise",
      "Hell",
      "Tawheed",
      "Accountability",
    ],
    context:
      "Named after Mount Sinai where Moses received revelation.",
  },
  53: {
    number: 53,
    rukus: 3,
    words: 360,
    letters: 1518,
    period: "Meccan",
    themeSummary:
      "The Star — the Prophet's night journey.",
    keyTopics: ["Isra and Mi'raj", "Tawheed", "Accountability", "Angels"],
    context:
      "Contains the Prophet's description of his heavenly journey.",
  },
  54: {
    number: 54,
    rukus: 3,
    words: 402,
    letters: 1660,
    period: "Meccan",
    themeSummary:
      "The Moon — signs of Allah through history.",
    keyTopics: [
      "Moon splitting",
      "Noah's flood",
      "Aad",
      "Thamud",
      "Lut",
      "Pharaoh",
    ],
    context:
      "Named after the miracle of moon splitting.",
  },
  55: {
    number: 55,
    rukus: 3,
    words: 352,
    letters: 1476,
    period: "Medinan",
    themeSummary:
      "The Beneficent — Allah's countless blessings.",
    keyTopics: [
      "Allah's mercy",
      "Paradise description",
      "Jinn and men",
      "Gratitude",
    ],
    context:
      'Famous for repeated refrain "Which of the favors of your Lord would you deny?"',
  },
  56: {
    number: 56,
    rukus: 3,
    words: 379,
    letters: 1575,
    period: "Meccan",
    themeSummary:
      "The Inevitable — three categories of people on Judgment Day.",
    keyTopics: ["Day of Judgment", "Three groups", "Creation", "Quran"],
    context:
      "Recommended to recite daily for protection from poverty.",
  },
  57: {
    number: 57,
    rukus: 4,
    words: 575,
    letters: 2412,
    period: "Medinan",
    themeSummary:
      "The Iron — faith, charity, and divine power.",
    keyTopics: ["Faith", "Charity", "Prophethood", "Iron", "Spending"],
    context:
      "Contains verse about iron being sent down with great benefits.",
  },
  58: {
    number: 58,
    rukus: 3,
    words: 475,
    letters: 1982,
    period: "Medinan",
    themeSummary:
      "The Pleading Woman — social justice and hypocrisy.",
    keyTopics: [
      "Zihar",
      "Social justice",
      "Hypocrisy",
      "Secret counsel",
      "Charity",
    ],
    context:
      "Named after a woman who complained to the Prophet about her husband.",
  },
  59: {
    number: 59,
    rukus: 3,
    words: 448,
    letters: 1879,
    period: "Medinan",
    themeSummary:
      "The Exile — the expulsion of Banu Nadir.",
    keyTopics: [
      "Banu Nadir expulsion",
      "Brotherhood",
      "Hypocrisy",
      "God's attributes",
    ],
    context:
      "Revealed after expulsion of Banu Nadir from Madinah.",
  },
  60: {
    number: 60,
    rukus: 2,
    words: 347,
    letters: 1441,
    period: "Medinan",
    themeSummary:
      "She Examined — relations and loyalties in faith.",
    keyTopics: [
      "Relations with non-Muslims",
      "Loyalty",
      "Tests of faith",
    ],
    context:
      "Deals with Muslim women who migrated to Madinah.",
  },
  61: {
    number: 61,
    rukus: 2,
    words: 226,
    letters: 947,
    period: "Medinan",
    themeSummary:
      "The Ranks — unity and struggle in faith.",
    keyTopics: [
      "Jesus's prophecy of Muhammad",
      "Unity",
      "Struggle",
      "Allah's love",
    ],
    context:
      "Jesus's prophecy about Ahmad (Muhammad).",
  },
  62: {
    number: 62,
    rukus: 2,
    words: 177,
    letters: 742,
    period: "Medinan",
    themeSummary:
      "The Congregation — the Friday prayer.",
    keyTopics: ["Friday prayer", "Knowledge", "Tawheed", "Gratitude"],
    context:
      "Establishes Friday as the day of congregational prayer.",
  },
  63: {
    number: 63,
    rukus: 2,
    words: 181,
    letters: 744,
    period: "Medinan",
    themeSummary:
      "The Hypocrites — warning against hypocrisy.",
    keyTopics: ["Hypocrisy", "Wealth", "Knowledge", "Death"],
    context:
      "Warns against the characteristics of hypocrites.",
  },
  64: {
    number: 64,
    rukus: 2,
    words: 242,
    letters: 1011,
    period: "Medinan",
    themeSummary:
      "The Mutual Disillusion — accountability on Judgment Day.",
    keyTopics: [
      "Tawheed",
      "Accountability",
      "Forgiveness",
      "Family",
      "Charity",
    ],
    context:
      "Named after mutual loss on Day of Judgment.",
  },
  65: {
    number: 65,
    rukus: 4,
    words: 290,
    letters: 1207,
    period: "Medinan",
    themeSummary:
      "The Divorce — Islamic divorce regulations.",
    keyTopics: [
      "Divorce laws",
      "Waiting period",
      "Provision",
      "Trust in Allah",
    ],
    context:
      "Establishes Islamic divorce regulations.",
  },
  66: {
    number: 66,
    rukus: 2,
    words: 245,
    letters: 1015,
    period: "Medinan",
    themeSummary:
      "The Prohibition — oaths, repentance, and faith.",
    keyTopics: ["Oaths", "Repentance", "Prophet's wives", "Faith", "Examples"],
    context:
      "Addresses an incident involving the Prophet's household.",
  },
  67: {
    number: 67,
    rukus: 2,
    words: 332,
    letters: 1379,
    period: "Meccan",
    themeSummary:
      "The Sovereignty — protection from punishment.",
    keyTopics: [
      "Allah's sovereignty",
      "Creation",
      "Hell",
      "Paradise",
      "Signs",
    ],
    context:
      "Recommended to recite nightly for protection from grave punishment.",
  },
  68: {
    number: 68,
    rukus: 2,
    words: 301,
    letters: 1254,
    period: "Meccan",
    themeSummary:
      "The Pen — patience, truth, and the Prophet's character.",
    keyTopics: [
      "Pen",
      "Prophet's character",
      "Owners of the Garden",
      "Jonah",
    ],
    context:
      "One of the earliest revealed surahs. Defends the Prophet's character.",
  },
  69: {
    number: 69,
    rukus: 2,
    words: 260,
    letters: 1085,
    period: "Meccan",
    themeSummary:
      "The Reality — the Day of Judgment in vivid detail.",
    keyTopics: [
      "Day of Judgment",
      "Past nations",
      "Quran",
      "Accountability",
    ],
    context:
      "Vivid description of the Day of Judgment.",
  },
  70: {
    number: 70,
    rukus: 2,
    words: 217,
    letters: 906,
    period: "Meccan",
    themeSummary:
      "The Ascending Stairways — patience and accountability.",
    keyTopics: ["Patience", "Prayer", "Day of Judgment", "Accountability"],
    context:
      "Describes the ascending pathways on the Day of Judgment.",
  },
  71: {
    number: 71,
    rukus: 2,
    words: 251,
    letters: 1040,
    period: "Meccan",
    themeSummary:
      "Noah — patience in calling to Allah.",
    keyTopics: ["Noah's preaching", "Patience", "Flood", "Tawheed"],
    context:
      "Contains Noah's prayer and his long mission to his people.",
  },
  72: {
    number: 72,
    rukus: 2,
    words: 286,
    letters: 1197,
    period: "Meccan",
    themeSummary:
      "The Jinn — the jinn who believed in the Quran.",
    keyTopics: [
      "Jinn hearing Quran",
      "Tawheed",
      "Guidance",
      "Prayer",
      "Provision",
    ],
    context:
      "Named after the jinn who heard the Quran and believed.",
  },
  73: {
    number: 73,
    rukus: 2,
    words: 200,
    letters: 837,
    period: "Meccan",
    themeSummary:
      "The Enshrouded One — the night prayer.",
    keyTopics: ["Night prayer", "Quran recitation", "Patience", "Charity"],
    context:
      "Early revelation establishing the night prayer (Tahajjud).",
  },
  74: {
    number: 74,
    rukus: 2,
    words: 256,
    letters: 1069,
    period: "Meccan",
    themeSummary:
      "The Cloaked One — warning and accountability.",
    keyTopics: [
      "Warning",
      "Tawheed",
      "Hell",
      "Accountability",
      "Prayer",
      "Charity",
    ],
    context:
      "One of the very first surahs revealed to the Prophet.",
  },
  75: {
    number: 75,
    rukus: 2,
    words: 164,
    letters: 688,
    period: "Meccan",
    themeSummary:
      "The Resurrection — the reality of the Day of Judgment.",
    keyTopics: [
      "Resurrection",
      "Day of Judgment",
      "Record of deeds",
      "Human creation",
    ],
    context:
      "Powerful description of the resurrection and judgment.",
  },
  76: {
    number: 76,
    rukus: 2,
    words: 244,
    letters: 1015,
    period: "Medinan",
    themeSummary:
      "The Human — the reward of the righteous.",
    keyTopics: [
      "Human creation",
      "Free will",
      "Paradise",
      "Charity",
      "Reward",
    ],
    context:
      'Also known as "Ad-Dahr" (Time). Revealed about Ali and Fatimah\'s charity.',
  },
  77: {
    number: 77,
    rukus: 2,
    words: 181,
    letters: 754,
    period: "Meccan",
    themeSummary:
      "The Emissaries — signs and the Day of Judgment.",
    keyTopics: [
      "Day of Judgment",
      "Past nations",
      "Signs",
      "Creation",
      "Accountability",
    ],
    context:
      "Named after the emissaries/winds sent by Allah.",
  },
  78: {
    number: 78,
    rukus: 2,
    words: 174,
    letters: 725,
    period: "Meccan",
    themeSummary:
      "The Tidings — the great news of the Hereafter.",
    keyTopics: ["Day of Judgment", "Creation", "Signs", "Hell", "Paradise"],
    context:
      'Named "An-Naba" (The Great News) referring to the Day of Judgment.',
  },
  79: {
    number: 79,
    rukus: 2,
    words: 185,
    letters: 771,
    period: "Meccan",
    themeSummary:
      "Those Who Drag Forth — resurrection and accountability.",
    keyTopics: [
      "Resurrection",
      "Moses",
      "Tawheed",
      "Creation",
      "Accountability",
    ],
    context:
      "Vivid imagery of the Day of Judgment.",
  },
  80: {
    number: 80,
    rukus: 1,
    words: 133,
    letters: 548,
    period: "Meccan",
    themeSummary:
      "He Frowned — equality in Islam.",
    keyTopics: [
      "Equality",
      "Quran",
      "Creation",
      "Day of Judgment",
      "Accountability",
    ],
    context:
      "Revealed when the Prophet frowned at a blind man seeking knowledge.",
  },
  81: {
    number: 81,
    rukus: 1,
    words: 104,
    letters: 431,
    period: "Meccan",
    themeSummary:
      "The Overthrowing — cosmic events of the Last Day.",
    keyTopics: [
      "End of the world",
      "Day of Judgment",
      "Quran",
      "Stars",
    ],
    context:
      "Dramatic description of cosmic upheaval on Judgment Day.",
  },
  82: {
    number: 82,
    rukus: 1,
    words: 81,
    letters: 339,
    period: "Meccan",
    themeSummary:
      "The Cleaving — the splitting of the sky.",
    keyTopics: [
      "Day of Judgment",
      "Angels as scribes",
      "Accountability",
      "Righteousness",
    ],
    context:
      "Describes the splitting of the sky on Judgment Day.",
  },
  83: {
    number: 83,
    rukus: 1,
    words: 169,
    letters: 700,
    period: "Meccan",
    themeSummary:
      "The Defrauding — justice in all dealings.",
    keyTopics: ["Honest measurement", "Day of Judgment", "Records of deeds"],
    context:
      "Warns against cheating in measurements and weights.",
  },
  84: {
    number: 84,
    rukus: 1,
    words: 108,
    letters: 454,
    period: "Meccan",
    themeSummary:
      "The Splitting Open — the Day of Judgment.",
    keyTopics: [
      "Day of Judgment",
      "Accountability",
      "Resurrection",
      "Quran",
      "Deeds",
    ],
    context:
      "Describes the splitting of the sky and earth.",
  },
  85: {
    number: 85,
    rukus: 1,
    words: 109,
    letters: 451,
    period: "Meccan",
    themeSummary:
      "The Mansions of the Stars — persecution and faith.",
    keyTopics: [
      "Persecution of believers",
      "Tawheed",
      "Day of Judgment",
      "Allah's power",
    ],
    context:
      "References the People of the Ditch who were burned alive for faith.",
  },
  86: {
    number: 86,
    rukus: 1,
    words: 61,
    letters: 251,
    period: "Meccan",
    themeSummary:
      "The Nightcomer — creation and accountability.",
    keyTopics: [
      "Tawheed",
      "Creation",
      "Quran as protector",
      "Accountability",
    ],
    context: "Named after the piercing star.",
  },
  87: {
    number: 87,
    rukus: 1,
    words: 72,
    letters: 295,
    period: "Meccan",
    themeSummary:
      "The Most High — praise and success.",
    keyTopics: ["Praise of Allah", "Creation", "Quran", "Success"],
    context:
      "The Prophet used to recite this in Friday prayers.",
  },
  88: {
    number: 88,
    rukus: 1,
    words: 92,
    letters: 383,
    period: "Meccan",
    themeSummary:
      "The Overwhelming — the Day of Judgment.",
    keyTopics: [
      "Day of Judgment",
      "Hell",
      "Paradise",
      "Reflection on creation",
    ],
    context:
      "The Prophet recited this in Eid and Friday prayers.",
  },
  89: {
    number: 89,
    rukus: 1,
    words: 139,
    letters: 572,
    period: "Meccan",
    themeSummary:
      "The Dawn — lessons from destroyed nations.",
    keyTopics: [
      "Past nations",
      "Day of Judgment",
      "Contentment",
      "Accountability",
    ],
    context:
      "Named after the dawn. Mentions destruction of Aad, Thamud, and Pharaoh.",
  },
  90: {
    number: 90,
    rukus: 1,
    words: 83,
    letters: 344,
    period: "Meccan",
    themeSummary:
      "The City — struggle and the uphill path.",
    keyTopics: ["Struggle", "Free will", "Righteous path", "Accountability"],
    context: "Swears by Makkah (the city).",
  },
  91: {
    number: 91,
    rukus: 1,
    words: 69,
    letters: 291,
    period: "Meccan",
    themeSummary:
      "The Sun — the soul and its purification.",
    keyTopics: ["Soul and its purification", "Thamud", "Accountability"],
    context: "Swears by the sun and its phenomena.",
  },
  92: {
    number: 92,
    rukus: 1,
    words: 71,
    letters: 292,
    period: "Meccan",
    themeSummary:
      "The Night — effort, reward, and accountability.",
    keyTopics: ["Effort and reward", "Charity", "Tawheed", "Accountability"],
    context:
      "Swears by the night and day as contrasting signs.",
  },
  93: {
    number: 93,
    rukus: 1,
    words: 40,
    letters: 167,
    period: "Meccan",
    themeSummary:
      "The Morning Hours — comfort to the Prophet.",
    keyTopics: [
      "Allah's favor to Prophet",
      "Orphans",
      "Needy",
      "Gratitude",
    ],
    context:
      "Revealed after a period of no revelation to comfort the Prophet.",
  },
  94: {
    number: 94,
    rukus: 1,
    words: 29,
    letters: 122,
    period: "Meccan",
    themeSummary:
      "The Relief — ease after hardship.",
    keyTopics: ["Relief after hardship", "Gratitude", "Worship", "Hope"],
    context:
      'Paired with Ad-Duha. "Indeed, with hardship comes ease."',
  },
  95: {
    number: 95,
    rukus: 1,
    words: 34,
    letters: 142,
    period: "Meccan",
    themeSummary:
      "The Fig — human potential and accountability.",
    keyTopics: ["Human creation", "Best of stature", "Faith", "Accountability"],
    context:
      "Swears by the fig, olive, Mount Sinai, and Makkah.",
  },
  96: {
    number: 96,
    rukus: 1,
    words: 72,
    letters: 288,
    period: "Meccan",
    themeSummary:
      "The Clot — the very first revelation.",
    keyTopics: ["First revelation", "Knowledge", "Creation", "Arrogance"],
    context:
      "The VERY FIRST verses revealed to Prophet Muhammad.",
  },
  97: {
    number: 97,
    rukus: 1,
    words: 30,
    letters: 118,
    period: "Meccan",
    themeSummary:
      "The Power — the Night of Decree.",
    keyTopics: ["Laylatul Qadr", "Quran revelation", "Angels", "Peace"],
    context:
      "Describes the Night of Power, better than 1000 months.",
  },
  98: {
    number: 98,
    rukus: 1,
    words: 93,
    letters: 393,
    period: "Medinan",
    themeSummary:
      "The Clear Proof — the true religion after the Prophet.",
    keyTopics: [
      "Tawheed",
      "People of the Book",
      "Righteous",
      "Accountability",
    ],
    context:
      "Clarifies the true religion after the arrival of the Prophet.",
  },
  99: {
    number: 99,
    rukus: 1,
    words: 36,
    letters: 152,
    period: "Medinan",
    themeSummary:
      "The Earthquake — the Day of Judgment.",
    keyTopics: [
      "Day of Judgment",
      "Earth's shaking",
      "Deeds",
      "Accountability",
    ],
    context:
      "Describes the earthquake on Judgment Day.",
  },
  100: {
    number: 100,
    rukus: 1,
    words: 40,
    letters: 172,
    period: "Meccan",
    themeSummary:
      "The Chargers — gratitude and accountability.",
    keyTopics: [
      "Gratitude",
      "Ungratefulness",
      "Day of Judgment",
      "Accountability",
    ],
    context: "Swears by the charging war horses.",
  },
  101: {
    number: 101,
    rukus: 1,
    words: 36,
    letters: 148,
    period: "Meccan",
    themeSummary:
      "The Calamity — the striking event of Judgment Day.",
    keyTopics: [
      "Day of Judgment",
      "Scales of deeds",
      "Paradise",
      "Hell",
    ],
    context:
      "Vivid description of the striking calamity.",
  },
  102: {
    number: 102,
    rukus: 1,
    words: 28,
    letters: 120,
    period: "Meccan",
    themeSummary:
      "The Rivalry in World Increase — the danger of worldly competition.",
    keyTopics: [
      "Worldly competition",
      "Death",
      "Accountability",
      "Knowledge",
    ],
    context:
      "Warns against rivalry in worldly possessions.",
  },
  103: {
    number: 103,
    rukus: 1,
    words: 14,
    letters: 70,
    period: "Meccan",
    themeSummary:
      "The Declining Day — time, faith, and patience.",
    keyTopics: ["Time", "Faith", "Righteous deeds", "Truth", "Patience"],
    context:
      "Imam Shafi'i said if only this surah was revealed, it would be sufficient.",
  },
  104: {
    number: 104,
    rukus: 1,
    words: 33,
    letters: 136,
    period: "Meccan",
    themeSummary:
      "The Traducer — the danger of slander and greed.",
    keyTopics: ["Slander", "Greed", "Hellfire", "Accountability"],
    context:
      "Warns against backbiting and wealth accumulation.",
  },
  105: {
    number: 105,
    rukus: 1,
    words: 23,
    letters: 96,
    period: "Meccan",
    themeSummary:
      "The Elephant — Allah's protection of Makkah.",
    keyTopics: ["Army of the Elephant", "Allah's protection", "Makkah"],
    context:
      "Refers to Abraha's failed attack on Makkah in the year Prophet was born.",
  },
  106: {
    number: 106,
    rukus: 1,
    words: 17,
    letters: 73,
    period: "Meccan",
    themeSummary:
      "Quraysh — the tribe's blessings and gratitude.",
    keyTopics: [
      "Quraysh's security",
      "Provision",
      "Gratitude",
      "Tawheed",
    ],
    context:
      "Reminds Quraysh of Allah's blessings of safety and provision.",
  },
  107: {
    number: 107,
    rukus: 1,
    words: 25,
    letters: 104,
    period: "Meccan",
    themeSummary:
      "The Small Kindnesses — signs of denying the religion.",
    keyTopics: [
      "Hypocrisy",
      "Neglecting prayer",
      "Refusing small help",
      "Orphans",
    ],
    context:
      "Describes characteristics of those who deny the religion.",
  },
  108: {
    number: 108,
    rukus: 1,
    words: 10,
    letters: 42,
    period: "Meccan",
    themeSummary:
      "The Abundance — comfort and assurance to the Prophet.",
    keyTopics: ["Abundance", "Worship", "Sacrifice", "Enemy's end"],
    context:
      "Shortest surah with 3 verses. Given to comfort the Prophet.",
  },
  109: {
    number: 109,
    rukus: 1,
    words: 27,
    letters: 99,
    period: "Meccan",
    themeSummary:
      "The Disbelievers — declaration of pure monotheism.",
    keyTopics: ["Tawheed", "Freedom of religion", "Worship", "Sincerity"],
    context:
      "Declares clear separation from idolatry.",
  },
  110: {
    number: 110,
    rukus: 1,
    words: 19,
    letters: 81,
    period: "Medinan",
    themeSummary:
      "The Divine Support — the conquest of Makkah.",
    keyTopics: ["Victory", "Conquest", "Praise", "Forgiveness"],
    context:
      "One of the last complete surahs revealed before Prophet's death.",
  },
  111: {
    number: 111,
    rukus: 1,
    words: 21,
    letters: 80,
    period: "Meccan",
    themeSummary:
      "The Palm Fiber — the condemnation of Abu Lahab.",
    keyTopics: ["Abu Lahab", "Opposition to Islam", "Divine punishment"],
    context:
      "Condemns Abu Lahab, the Prophet's uncle who opposed Islam.",
  },
  112: {
    number: 112,
    rukus: 1,
    words: 24,
    letters: 101,
    period: "Meccan",
    themeSummary:
      "The Sincerity — the essence of Tawheed.",
    keyTopics: ["Tawheed", "Allah's nature", "Oneness", "Sincerity"],
    context:
      "Equals one-third of the Quran in reward. The essence of monotheism.",
  },
  113: {
    number: 113,
    rukus: 1,
    words: 23,
    letters: 95,
    period: "Meccan",
    themeSummary:
      "The Daybreak — seeking protection from evil.",
    keyTopics: [
      "Seeking refuge from evil",
      "Magic",
      "Envy",
      "Darkness",
    ],
    context:
      'One of the two "Al-Mu\'awwidhatayn" (seeking refuge surahs).',
  },
  114: {
    number: 114,
    rukus: 1,
    words: 20,
    letters: 80,
    period: "Meccan",
    themeSummary:
      "Mankind — seeking protection from Satan.",
    keyTopics: [
      "Seeking refuge from Satan",
      "Whisperings",
      "Evil",
      "Lordship of Allah",
    ],
    context:
      "The final surah of the Quran. Seeks refuge in Allah from all evil.",
  },
};

/**
 * Get detailed information for a surah by its number (1-114).
 */
export function getSurahInfo(num: number): SurahDetailedInfo | undefined {
  return surahInfoData[num];
}

/**
 * Get the number of rukus for a surah by its number (1-114).
 * Returns 0 if the surah is not found.
 */
export function getSurahRukus(num: number): number {
  return surahInfoData[num]?.rukus ?? 0;
}

/**
 * Get the word count for a surah by its number (1-114).
 * Returns 0 if the surah is not found.
 */
export function getSurahWords(num: number): number {
  return surahInfoData[num]?.words ?? 0;
}