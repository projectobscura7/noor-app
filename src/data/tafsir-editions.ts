export interface TafsirEdition {
  id: string;
  name: string;
  nameAr: string;
  author: string;
  authorAr: string;
  language: string;
  languageName: string;
  dir: 'ltr' | 'rtl';
  category: 'classic' | 'contemporary' | 'simplified' | 'translation-based';
  description: string;
  descriptionAr: string;
  verseCount: number;
  icon: string;
  color: string;
  featured: boolean;
}

export const TAFSIR_CATEGORIES = [
  { id: 'classic' as const, label: 'Classic', labelAr: 'كلاسيكية', icon: '🏛️' },
  { id: 'contemporary' as const, label: 'Contemporary', labelAr: 'معاصرة', icon: '✨' },
  { id: 'simplified' as const, label: 'Simplified', labelAr: 'مبسطة', icon: '📝' },
  { id: 'translation-based' as const, label: 'Translated', labelAr: 'مترجمة', icon: '🌍' },
] as const;

export const TAFSIR_EDITIONS: TafsirEdition[] = [
  // ── Arabic Classic ──────────────────────────────────────────────────
  {
    id: 'ar.tafsir.baghawy',
    name: 'Tafsir Al-Baghawi',
    nameAr: 'تفسير البغوي',
    author: "Al-Husayn ibn Mas'ud Al-Baghawi",
    authorAr: 'الحسين بن مسعود البغوي',
    language: 'ar',
    languageName: 'Arabic',
    dir: 'rtl',
    category: 'classic',
    description:
      'A classical tafsir that focuses on hadith-based interpretation, selecting the most authentic narrations to explain Quranic verses.',
    descriptionAr:
      'تفسير كلاسيكي يركز على التفسير المبني على الأحاديث، يختار أصح الروايات لتفسير الآيات القرآنية.',
    verseCount: 6236,
    icon: '📖',
    color: 'emerald',
    featured: true,
  },
  {
    id: 'ar.tafsir.qurtubi',
    name: 'Tafsir Al-Qurtubi',
    nameAr: 'تفسير القرطبي',
    author: 'Muhammad ibn Ahmad Al-Qurtubi',
    authorAr: 'محمد بن أحمد القرطبي',
    language: 'ar',
    languageName: 'Arabic',
    dir: 'rtl',
    category: 'classic',
    description:
      'A comprehensive fiqh-oriented tafsir renowned for its detailed discussion of Islamic jurisprudence derived from Quranic verses.',
    descriptionAr:
      'تفسير شامل موجه نحو الفقه، مشهور بمناقشته المفصلة لأحكام الفقه الإسلامي المستنبطة من الآيات القرآنية.',
    verseCount: 6236,
    icon: '🕌',
    color: 'amber',
    featured: true,
  },
  {
    id: 'ar.tafsir.tabari',
    name: 'Tafsir At-Tabari',
    nameAr: 'تفسير الطبري',
    author: 'Ibn Jarir At-Tabari',
    authorAr: 'ابن جرير الطبري',
    language: 'ar',
    languageName: 'Arabic',
    dir: 'rtl',
    category: 'classic',
    description:
      'Known as the mother of all tafsirs, this monumental work gathers and evaluates all available interpretations from the early scholars.',
    descriptionAr:
      'يُعرف بأم التفاسير، هذا العمل الضخم يجمع ويُقيّم جميع التفاسير المتاحة من العلماء الأوائل.',
    verseCount: 6236,
    icon: '📚',
    color: 'violet',
    featured: true,
  },
  {
    id: 'ar.tafsir.ibnkathir',
    name: 'Tafsir Ibn Kathir',
    nameAr: 'تفسير ابن كثير',
    author: "Isma'il ibn Kathir",
    authorAr: 'إسماعيل بن كثير',
    language: 'ar',
    languageName: 'Arabic',
    dir: 'rtl',
    category: 'classic',
    description:
      'The most popular hadith-focused tafsir, emphasizing interpretation through Quran, authentic Sunnah, and the sayings of the Companions.',
    descriptionAr:
      'أشهر تفسير مبني على الأحاديث، يركز على التفسير بالقرآن والسنة النبوية الصحيحة وأقوال الصحابة.',
    verseCount: 6236,
    icon: '🎓',
    color: 'rose',
    featured: true,
  },
  {
    id: 'ar.tafsir.alalusi',
    name: "Ruh Al-Ma'ani",
    nameAr: 'روح المعاني',
    author: 'Al-Alusi',
    authorAr: 'الآلوسي',
    language: 'ar',
    languageName: 'Arabic',
    dir: 'rtl',
    category: 'classic',
    description:
      'A Sufi-influenced linguistic tafsir that explores deep meanings, rhetorical beauty, and spiritual dimensions of the Quran.',
    descriptionAr:
      'تفسير لغوي متأثر بالصوفية يستكشف المعاني العميقة والجمال البلاغي والأبعاد الروحية للقرآن.',
    verseCount: 6236,
    icon: '✨',
    color: 'indigo',
    featured: false,
  },
  {
    id: 'ar.tafsir.wahidi',
    name: 'Al-Wajiz',
    nameAr: 'الوجيز',
    author: 'Al-Wahidi',
    authorAr: 'الواحدي',
    language: 'ar',
    languageName: 'Arabic',
    dir: 'rtl',
    category: 'classic',
    description:
      'A concise summary tafsir that provides brief, clear explanations of Quranic verses drawn from earlier major works.',
    descriptionAr:
      'تفسير موجز يقدم شروحات موجزة وواضحة للآيات القرآنية مستندًا إلى الأعمال الرئيسية السابقة.',
    verseCount: 6236,
    icon: '📝',
    color: 'teal',
    featured: false,
  },

  // ── Arabic Contemporary / Simplified ────────────────────────────────
  {
    id: 'ar.muyassar',
    name: 'Al-Muyassar',
    nameAr: 'التفسير الميسر',
    author: 'Scholars of the King Fahd Complex',
    authorAr: 'مجموعة من العلماء بمجمع الملك فهد',
    language: 'ar',
    languageName: 'Arabic',
    dir: 'rtl',
    category: 'simplified',
    description:
      'A simplified modern Arabic tafsir produced by the King Fahd Complex, using clear and accessible language for all readers.',
    descriptionAr:
      'تفسير عربي حديث مبسط أعدّه مجمع الملك فهد، بلغة واضحة وسهلة الفهم لجميع القراء.',
    verseCount: 6236,
    icon: '📖',
    color: 'sky',
    featured: true,
  },
  {
    id: 'ar.tafsir.saadi',
    name: 'Tafsir As-Sa\'di',
    nameAr: 'تفسير السعدي',
    author: 'Abdurrahman As-Sa\'di',
    authorAr: 'عبد الرحمن السعدي',
    language: 'ar',
    languageName: 'Arabic',
    dir: 'rtl',
    category: 'contemporary',
    description:
      'A clear, modern tafsir known for its balanced approach, combining scholarly accuracy with accessible language and practical guidance.',
    descriptionAr:
      'تفسير واضح وحديث يتميز بمنهجه المتوازن الذي يجمع بين الدقة العلمية واللغة السهلة والتوجيه العملي.',
    verseCount: 6236,
    icon: '🌟',
    color: 'cyan',
    featured: true,
  },

  // ── English ─────────────────────────────────────────────────────────
  {
    id: 'en.tafsir.saadi',
    name: 'Tafsir As-Sa\'di (English)',
    nameAr: 'تفسير السعدي (الإنجليزية)',
    author: 'Abdurrahman As-Sa\'di',
    authorAr: 'عبد الرحمن السعدي',
    language: 'en',
    languageName: 'English',
    dir: 'ltr',
    category: 'translation-based',
    description:
      'An English translation of the renowned Tafsir As-Sa\'di, offering clear and practical interpretation of the Quranic message.',
    descriptionAr:
      'ترجمة إنجليزية لتفسير السعدي الشهير، تقدم تفسيرًا واضحًا وعمليًا للرسالة القرآنية.',
    verseCount: 6236,
    icon: '📗',
    color: 'emerald',
    featured: true,
  },
  {
    id: 'en.tafsir.ibnkathir',
    name: 'Tafsir Ibn Kathir (English)',
    nameAr: 'تفسير ابن كثير (الإنجليزية)',
    author: 'Isma\'il ibn Kathir',
    authorAr: 'إسماعيل بن كثير',
    language: 'en',
    languageName: 'English',
    dir: 'ltr',
    category: 'translation-based',
    description:
      'An English translation of the famous Tafsir Ibn Kathir (partial, approximately 3000 verses), focusing on hadith-based explanation.',
    descriptionAr:
      'ترجمة إنجليزية لتفسير ابن كثير الشهير (جزئي، حوالي 3000 آية)، يركز على التفسير المبني على الأحاديث.',
    verseCount: 3000,
    icon: '📘',
    color: 'amber',
    featured: true,
  },

  // ── Urdu ────────────────────────────────────────────────────────────
  {
    id: 'ur.jalandhari',
    name: 'Tafsir by Jalandhari',
    nameAr: 'تفسير جالندهري (الأردية)',
    author: 'Ahmad Ali Jalandhari',
    authorAr: 'أحمد علي جالندهري',
    language: 'ur',
    languageName: 'Urdu',
    dir: 'rtl',
    category: 'translation-based',
    description:
      'A comprehensive Urdu tafsir known for its eloquent style and clarity, making Quranic interpretation accessible to Urdu-speaking audiences.',
    descriptionAr:
      'تفسير أردي شامل يتميز بأسلوبه البليغ ووضوحه، يجعل تفسير القرآن متاحًا للمتحدثين بالأردية.',
    verseCount: 6236,
    icon: '📙',
    color: 'rose',
    featured: true,
  },

  // ── Other Languages ─────────────────────────────────────────────────
  {
    id: 'id.muntakhab',
    name: 'Tafsir Al-Muntakhab',
    nameAr: 'تفسير المختار (الإندونيسية)',
    author: 'Ministry of Religious Affairs (Indonesia)',
    authorAr: 'وزارة الشؤون الدينية (إندونيسيا)',
    language: 'id',
    languageName: 'Indonesian',
    dir: 'ltr',
    category: 'translation-based',
    description:
      'An Indonesian tafsir prepared by a team of scholars, offering a well-structured and authoritative interpretation in Bahasa Indonesia.',
    descriptionAr:
      'تفسير إندونيسي أعدّه فريق من العلماء، يقدم تفسيرًا منظمًا وموثوقًا باللغة الإندونيسية.',
    verseCount: 6236,
    icon: '🌏',
    color: 'teal',
    featured: true,
  },
  {
    id: 'ms.tafsir',
    name: 'Tafsir (Malay)',
    nameAr: 'تفسير (الملايو)',
    author: 'Malaysian Scholars',
    authorAr: 'علماء ماليزيون',
    language: 'ms',
    languageName: 'Malay',
    dir: 'ltr',
    category: 'translation-based',
    description:
      'A Malay-language tafsir providing accessible Quranic interpretation for Malay-speaking Muslims in Southeast Asia.',
    descriptionAr:
      'تفسير باللغة الملايو يقدم تفسيرًا متاحًا للقرآن للمسلمين المتحدثين بالملايو في جنوب شرق آسيا.',
    verseCount: 6236,
    icon: '📖',
    color: 'orange',
    featured: false,
  },
  {
    id: 'tr.diyanet',
    name: 'Diyanet Tafsir',
    nameAr: 'تفسير ديانت (التركية)',
    author: 'Turkish Diyanet (Religious Affairs)',
    authorAr: 'الرئاسة الدينية التركية',
    language: 'tr',
    languageName: 'Turkish',
    dir: 'ltr',
    category: 'translation-based',
    description:
      'An official Turkish tafsir published by the Diyanet, offering a reliable and scholarly Quranic interpretation in modern Turkish.',
    descriptionAr:
      'تفسير تركي رسمي صادر عن الرئاسة الدينية، يقدم تفسيرًا موثوقًا وعلميًا للقرآن بالتركية الحديثة.',
    verseCount: 6236,
    icon: '🕌',
    color: 'red',
    featured: false,
  },
  {
    id: 'bn.tafsir',
    name: 'Tafsir (Bengali)',
    nameAr: 'تفسير (البنغالية)',
    author: 'Bengali Scholars',
    authorAr: 'علماء بنغاليون',
    language: 'bn',
    languageName: 'Bengali',
    dir: 'ltr',
    category: 'translation-based',
    description:
      'A Bengali tafsir making Quranic interpretation available to the large Bengali-speaking Muslim population.',
    descriptionAr:
      'تفسير بنغالي يجعل تفسير القرآن متاحًا للشعب المسلم الناطق بالبنغالية.',
    verseCount: 6236,
    icon: '📚',
    color: 'lime',
    featured: false,
  },
  {
    id: 'hi.tafsir',
    name: 'Tafsir (Hindi)',
    nameAr: 'تفسير (الهندية)',
    author: 'Hindi Scholars',
    authorAr: 'علماء هنود',
    language: 'hi',
    languageName: 'Hindi',
    dir: 'ltr',
    category: 'translation-based',
    description:
      'A Hindi tafsir providing Quranic interpretation in the Hindi language for Muslim communities across India.',
    descriptionAr:
      'تفسير هندي يقدم تفسير القرآن باللغة الهندية للجاليات المسلمة في جميع أنحاء الهند.',
    verseCount: 6236,
    icon: '📖',
    color: 'fuchsia',
    featured: false,
  },
  {
    id: 'zh.jian',
    name: 'Jian Tafsir',
    nameAr: 'تفسير جيان (الصينية)',
    author: 'Chinese Muslim Scholars',
    authorAr: 'علماء مسلمون صينيون',
    language: 'zh',
    languageName: 'Chinese',
    dir: 'ltr',
    category: 'translation-based',
    description:
      'A Chinese-language tafsir making the meanings and interpretation of the Quran accessible to Chinese-speaking Muslims.',
    descriptionAr:
      'تفسير باللغة الصينية يجعل معاني وتفسير القرآن متاحًا للمسلمين المتحدثين بالصينية.',
    verseCount: 6236,
    icon: '🌏',
    color: 'indigo',
    featured: false,
  },
  {
    id: 'fr.hamidullah',
    name: 'Tafsir by Hamidullah',
    nameAr: 'تفسير حميد الله (الفرنسية)',
    author: 'Muhammad Hamidullah',
    authorAr: 'محمد حميد الله',
    language: 'fr',
    languageName: 'French',
    dir: 'ltr',
    category: 'translation-based',
    description:
      'A French tafsir by the renowned scholar Muhammad Hamidullah, offering scholarly Quranic interpretation for Francophone audiences.',
    descriptionAr:
      'تفسير فرنسي للعالم الشهير محمد حميد الله، يقدم تفسيرًا علميًا للقرآن للجمهور الناطق بالفرنسية.',
    verseCount: 6236,
    icon: '📘',
    color: 'sky',
    featured: false,
  },
  {
    id: 'ru.kuliev',
    name: 'Kuliev Tafsir',
    nameAr: 'تفسير كولييف (الروسية)',
    author: 'Elmir Kuliev',
    authorAr: 'المير كولييف',
    language: 'ru',
    languageName: 'Russian',
    dir: 'ltr',
    category: 'translation-based',
    description:
      'A Russian tafsir by Elmir Kuliev, providing an accurate and thoughtful interpretation of the Quran for Russian-speaking Muslims.',
    descriptionAr:
      'تفسير روسي للمير كولييف، يقدم تفسيرًا دقيقًا ومتأنقًا للقرآن للمسلمين الناطقين بالروسية.',
    verseCount: 6236,
    icon: '📙',
    color: 'violet',
    featured: false,
  },
  {
    id: 'fa.ansarian',
    name: 'Ansarian Tafsir',
    nameAr: 'تفسير أنصاريان (الفارسية)',
    author: 'Husayn Ansarian',
    authorAr: 'حسين أنصاريان',
    language: 'fa',
    languageName: 'Persian / Farsi',
    dir: 'rtl',
    category: 'translation-based',
    description:
      'A Persian tafsir by Husayn Ansarian, offering insightful and accessible Quranic interpretation in the Farsi language.',
    descriptionAr:
      'تفسير فارسي لحسين أنصاريان، يقدم تفسيرًا ثاقبًا وسهل المنال للقرآن باللغة الفارسية.',
    verseCount: 6236,
    icon: '📖',
    color: 'amber',
    featured: false,
  },
  {
    id: 'ku.asan',
    name: 'Asan Tafsir',
    nameAr: 'تفسير آسان (الكردية)',
    author: 'Kurdish Scholars',
    authorAr: 'علماء أكراد',
    language: 'ku',
    languageName: 'Kurdish',
    dir: 'rtl',
    category: 'translation-based',
    description:
      'A simplified Kurdish tafsir making the meanings of the Quran accessible to Kurdish-speaking Muslims in an easy-to-understand style.',
    descriptionAr:
      'تفسير كردي مبسط يجعل معاني القرآن متاحة للمسلمين الناطقين بالكردية بأسلوب سهل الفهم.',
    verseCount: 6236,
    icon: '📝',
    color: 'orange',
    featured: false,
  },
  {
    id: 'tl.pagbangon',
    name: 'Pagbangon Tafsir',
    nameAr: 'تفسير باغبانغون (التاغالوغية)',
    author: 'Filipino Muslim Scholars',
    authorAr: 'علماء مسلمون فلبينيون',
    language: 'tl',
    languageName: 'Tagalog',
    dir: 'ltr',
    category: 'translation-based',
    description:
      'A Tagalog tafsir providing Quranic interpretation for Filipino Muslims, supporting religious understanding in the local language.',
    descriptionAr:
      'تفسير بالتاغالوغية يقدم تفسير القرآن للمسلمين الفلبينيين، يدعم الفهم الديني باللغة المحلية.',
    verseCount: 6236,
    icon: '📚',
    color: 'teal',
    featured: false,
  },
];

// ── Helper Functions ───────────────────────────────────────────────────

type TafsirCategory = TafsirEdition['category'];

export function getTafsirEditionsByCategory(category: TafsirCategory): TafsirEdition[] {
  return TAFSIR_EDITIONS.filter((e) => e.category === category);
}

export function getTafsirEditionsByLanguage(lang: string): TafsirEdition[] {
  return TAFSIR_EDITIONS.filter((e) => e.language === lang);
}

export function getFeaturedTafsirEditions(): TafsirEdition[] {
  return TAFSIR_EDITIONS.filter((e) => e.featured);
}

export function getTafsirEditionById(id: string): TafsirEdition | undefined {
  return TAFSIR_EDITIONS.find((e) => e.id === id);
}

export function getTafsirCategories(): { id: TafsirCategory; label: string; labelAr: string; icon: string }[] {
  return TAFSIR_CATEGORIES.map((c) => ({
    id: c.id,
    label: c.label,
    labelAr: c.labelAr,
    icon: c.icon,
  }));
}

export function getTafsirLanguages(): { code: string; name: string }[] {
  const seen = new Set<string>();
  const result: { code: string; name: string }[] = [];
  for (const edition of TAFSIR_EDITIONS) {
    if (!seen.has(edition.language)) {
      seen.add(edition.language);
      result.push({ code: edition.language, name: edition.languageName });
    }
  }
  return result;
}