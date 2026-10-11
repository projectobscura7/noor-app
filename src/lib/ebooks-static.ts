export interface Ebook {
    id: string;
    title: string;
    author: string;
    description: string;
    content: string;
    coverUrl: string;
    fileUrl: string;
    fileName: string;
    fileSize: number;
    category: string;
    pages: number;
    language: string;
    isFeatured: boolean;
    downloads: number;
    coverGradient: string;
    createdAt?: string | Date;
  }

// All PDFs hosted on archive.org (supports range requests) or emaanlibrary.com.
// Azeri (az) and Georgian (ka) books have rich text content for in-app reading.

export const STATIC_EBOOKS: Ebook[] = [
  // ===== English Books =====
  {
    id: 'seed-riyadh-as-saliheen',
    title: 'Riyadh as-Saliheen',
    author: 'Imam An-Nawawi',
    description: 'A compilation of verses from the Quran and Hadith that describe the ideal Muslim character. This renowned collection covers faith, purification, prayer, and many other aspects of daily life.',
    content: '',
    category: 'Hadith', pages: 599, language: 'English', isFeatured: true, fileSize: 26541720,
    coverUrl: '', coverGradient: 'from-violet-600 to-blue-600',
    fileUrl: 'https://archive.org/download/riyad-us-saliheen-pdf/riyad-us-saliheen-vol-1.pdf',
    fileName: 'Riyadh as-Saliheen.pdf',
    downloads: 2,
  },
  {
    id: 'seed-the-sealed-nectar',
    title: 'The Sealed Nectar',
    author: 'Safiur-Rahman Mubarakpuri',
    description: 'A comprehensive biography of Prophet Muhammad (PBUH) that won first prize in a worldwide competition. A beautiful account of the life of the final messenger.',
    content: '',
    category: 'Seerah', pages: 482, language: 'English', isFeatured: true, fileSize: 24117248,
    coverUrl: '', coverGradient: 'from-emerald-600 to-teal-700',
    fileUrl: 'https://archive.org/download/thesealednectar_201911/The%20Sealed%20Nectar.pdf',
    fileName: 'The Sealed Nectar.pdf',
    downloads: 14,
  },
  {
    id: 'seed-tafsir-ibn-kathir',
    title: 'Tafsir Ibn Kathir',
    author: 'Ibn Kathir',
    description: 'One of the most widely accepted explanations of the Quran, based on authentic Hadith and the statements of the Sahabah. The complete 10-volume abridged edition.',
    content: '',
    category: 'Tafsir', pages: 1200, language: 'English', isFeatured: true, fileSize: 78643200,
    coverUrl: '', coverGradient: 'from-amber-600 to-orange-700',
    fileUrl: 'https://archive.org/download/TafsirIbnKathirVolume0110English_201702/Tafsir%20Ibn%20Kathir%20-%20Volume%2001-10%20-%20English.pdf',
    fileName: 'Tafsir Ibn Kathir (10 vols).pdf',
    downloads: 31,
  },
  {
    id: 'seed-fortress-of-the-muslim',
    title: 'Fortress of the Muslim',
    author: 'Saeed bin Ali bin Wahf al-Qahtani',
    description: 'A comprehensive collection of daily supplications (duas) from the Quran and Sunnah. Hisn al-Muslim — the authentic fortress of remembrances.',
    content: `<h1>Hisn al-Muslim</h1><h2>Fortress of the Muslim</h2><p><em>A collection of authentic supplications from the Qur'an and Sunnah.</em></p><hr/><h3>Introduction</h3><p>Verily, all praise is for Allah. We praise Him, we seek His help, and we ask His forgiveness.</p><blockquote><p>"And your Lord says: Call upon Me, I will respond to you." <strong>— Qur'an 40:60</strong></p></blockquote><p>The Prophet ﷺ said: <strong>"Supplication is worship."</strong> (Tirmidhi)</p><h3>Morning Remembrances</h3><p>Upon waking up, say:</p><blockquote dir="rtl"><p>الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا وَإِلَيْهِ النُّشُورُ</p></blockquote><p><em>"Alhamdulillahil-ladhi ahyana ba'da ma amatana wa ilayhin-nushur."</em></p><p>All praise is for Allah who gave us life after taking it from us, and to Him is the resurrection.</p><h3>Evening Remembrances</h3><ul><li><strong>A'udhu bikalimatillahit-tammati min sharri ma khalaq</strong> — I seek refuge in the perfect words of Allah from the evil of what He has created.</li><li><strong>Bismillahil-ladhi la yadurru ma'as-mihi shay'un fil-ardi wa la fis-sama'i</strong> — In the name of Allah, with whose name nothing can cause harm.</li></ul><h3>Before Sleeping</h3><p>Recite the last three chapters of the Qur'an (Al-Ikhlas, Al-Falaq, An-Nas) and wipe over the body three times.</p>`,
    category: 'Dua & Dhikr', pages: 256, language: 'English', isFeatured: true, fileSize: 8388608,
    coverUrl: '', coverGradient: 'from-rose-600 to-pink-700',
    fileUrl: 'https://archive.org/download/HisnulMuslimEnglish/Hisnul-Muslim-English.pdf',
    fileName: 'Fortress of the Muslim.pdf',
    downloads: 47,
  },
  {
    id: 'seed-bulugh-al-maram',
    title: 'Bulugh al-Maram',
    author: 'Ibn Hajar al-Asqalani',
    description: 'A collection of Hadith pertaining to Islamic jurisprudence covering purification, prayer, fasting, pilgrimage, and other aspects of Fiqh.',
    content: '',
    category: 'Fiqh', pages: 488, language: 'English', isFeatured: false, fileSize: 18874368,
    coverUrl: '', coverGradient: 'from-indigo-600 to-blue-700',
    fileUrl: 'https://archive.org/download/BulughAl-maram-Alhamdulillah-library.blogspot.in.pdf/BulughAl-maram-Alhamdulillah-library.blogspot.in.pdf',
    fileName: 'Bulugh al-Maram.pdf',
    downloads: 9,
  },
  {
    id: 'seed-al-aqeedah-al-wasitiyyah',
    title: 'Al-Aqeedah al-Wasitiyyah',
    author: 'Ibn Taymiyyah',
    description: 'A foundational text on Islamic creed covering the core beliefs of Ahlus Sunnah wal Jama\'ah.',
    content: '',
    category: 'Aqeedah', pages: 128, language: 'English', isFeatured: false, fileSize: 5242880,
    coverUrl: '', coverGradient: 'from-red-600 to-rose-700',
    fileUrl: 'https://www.emaanlibrary.com/wp-content/uploads/2022/01/The-Creed-of-al-Wasitiyyah-Ibn-Taymiyyah.pdf',
    fileName: 'Al-Aqeedah al-Wasitiyyah.pdf',
    downloads: 6,
  },
  {
    id: 'seed-stories-of-the-prophets',
    title: 'Stories of the Prophets',
    author: 'Ibn Kathir',
    description: 'A collection of stories about the prophets mentioned in the Quran, drawn from authentic Islamic sources.',
    content: '',
    category: 'Islamic History', pages: 444, language: 'English', isFeatured: true, fileSize: 31457280,
    coverUrl: '', coverGradient: 'from-sky-600 to-cyan-700',
    fileUrl: 'https://archive.org/download/stories-of-the-prophets-by-ibn-kathir-english-pdf/stories-of-the%20prophets-by-ibn-kathir-english-pdf.pdf',
    fileName: 'Stories of the Prophets.pdf',
    downloads: 22,
  },
  {
    id: 'seed-muslim-character',
    title: 'Muslim Character',
    author: 'Muhammad Al-Ghazali',
    description: 'An exploration of the ideal Muslim character based on Quranic teachings and the Prophetic tradition.',
    content: '',
    category: 'Spirituality', pages: 320, language: 'English', isFeatured: false, fileSize: 13631488,
    coverUrl: '', coverGradient: 'from-lime-600 to-green-700',
    fileUrl: 'https://archive.org/download/PerfectMuslimCharacterInTheModernWorld.pdf/PerfectMuslimCharacterInTheModernWorld.pdf',
    fileName: 'Muslim Character.pdf',
    downloads: 4,
  },
  {
    id: 'seed-the-fundamentals-of-tawheed',
    title: 'The Fundamentals of Tawheed',
    author: 'Abu Ameenah Bilal Philips',
    description: 'A clear and comprehensive explanation of the Islamic concept of monotheism (Tawheed).',
    content: '',
    category: 'Aqeedah', pages: 292, language: 'English', isFeatured: false, fileSize: 9437184,
    coverUrl: '', coverGradient: 'from-emerald-600 to-cyan-700',
    fileUrl: 'https://archive.org/download/FP1151/1151.pdf',
    fileName: 'The Fundamentals of Tawheed.pdf',
    downloads: 11,
  },
  {
    id: 'seed-arabic-for-beginners',
    title: 'Arabic for Beginners',
    author: 'Dr. V. Abdur Rahim',
    description: 'A step-by-step guide to learning classical Arabic for understanding the Quran. Madinah Arabic Course Book 1.',
    content: '',
    category: 'Arabic Language', pages: 396, language: 'English', isFeatured: false, fileSize: 15728640,
    coverUrl: '', coverGradient: 'from-violet-600 to-purple-700',
    fileUrl: 'https://archive.org/download/ArabicLanguageCourseBooks/Madina_Book1_Arabic_Text.pdf',
    fileName: 'Arabic for Beginners.pdf',
    downloads: 7,
  },
  {
    id: 'seed-the-ideal-muslimah',
    title: 'The Ideal Muslimah',
    author: 'Muhammad Ali Al-Hashimi',
    description: 'A comprehensive guide for Muslim women on how to achieve true Islamic character and behavior.',
    content: '',
    category: 'Marriage & Family', pages: 376, language: 'English', isFeatured: false, fileSize: 18874368,
    coverUrl: '', coverGradient: 'from-pink-600 to-rose-700',
    fileUrl: 'https://archive.org/download/TheIdealMuslimah-alhamdulillah-library.blogspot.in.pdf/TheIdealMuslimah-alhamdulillah-library.blogspot.in.pdf',
    fileName: 'The Ideal Muslimah.pdf',
    downloads: 13,
  },
  {
    id: 'seed-goodnight-stories',
    title: 'Goodnight Stories from the Quran',
    author: 'Saniyasnain Khan',
    description: 'Beautifully illustrated Quran stories for children teaching valuable lessons.',
    content: '',
    category: 'Children', pages: 144, language: 'English', isFeatured: false, fileSize: 31457280,
    coverUrl: '', coverGradient: 'from-amber-600 to-yellow-700',
    fileUrl: 'https://archive.org/download/bedtime-quran-stories-sample/Bedtime%20Quran%20Stories_Sample.pdf',
    fileName: 'Goodnight Stories from the Quran.pdf',
    downloads: 5,
  },

  // ===== Azeri (Azerbaijani) Books =====
  {
    id: 'seed-az-islam-essentials',
    title: 'İslamın Əsasları',
    author: 'Various Scholars',
    description: 'İslam dininin əsasları — iman, ibadət və əxlaq haqqında hərtərəfli bələdçi. (Essentials of Islam — a comprehensive guide on faith, worship, and ethics in Azerbaijani.)',
    content: `<h1>İslamın Əsasları</h1><h2>Hərtərəfli Bələdçi</h2><p><em>İman, ibadət və əxlaq haqqında</em></p><hr/><h3>Giriş</h3><p>Həmd olsun Allaha — aləmlərin Rəbbinə. Biz Ona həmd edirik, Ondan kömək diləyirik və Ondan bağışlanmağımızı istəyirik.</p><blockquote dir="rtl"><p>بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</p></blockquote><p><em>"Rəhman və Rəhim olan Allahın adı ilə."</em></p><h3>İmanın Şərtləri</h3><p>İslamda iman altı şərtə əsaslanır:</p><ol><li><strong>Allaha inam</strong> — Tək Allaha iman gətirmək</li><li><strong>Mələklərə inam</strong> — Allahın mələklərinə inanmaq</li><li><strong>Kitablara inam</strong> — Tövrat, Zəbur, İncil və Qurana inanmaq</li><li><strong>Peyğəmbərlərə inam</strong> — Bütün peyğəmbərlərə inanmaq</li><li><strong>Axirət gününə inam</strong> — Qiyamət gününə inanmaq</li><li><strong>Qədərə inam</strong> — Hər şeyin Allahın təqdiri ilə olduğuna inanmaq</li></ol><h3>İslamın Beş Şərti</h3><ul><li><strong>Şəhadət</strong> — "Əşhədü ən la iləhə illəllah, və əşhədü ənnə Məhəmmədən rəsulullah"</li><li><strong>Namaz</strong> — Gündə beş vaxt namaz qılmaq</li><li><strong>Oruc</strong> — Ramazan ayında oruc tutmaq</li><li><strong>Zəkat</strong> — Malın zəkatını vermək</li><li><strong>Həcc</strong> — Qüdrəti çatanlara Həccə getmək</li></ul><h3>Gündəlik Dualar</h3><p>Səhər oyananda oxunan dua:</p><blockquote dir="rtl"><p>الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا وَإِلَيْهِ النُّشُورُ</p></blockquote><p><em>"Həmd olsun Allaha ki, bizi öldürdükdən sonra diriltdi və dönüş Onadır."</em></p><hr/><p style="text-align:center;opacity:0.6;font-size:0.85em">Bu, Azərbaycan dilində zəngin mətn məzmunu nümunəsidir.</p>`,
    category: 'Aqeedah', pages: 180, language: 'Azeri', isFeatured: true, fileSize: 0,
    coverUrl: '', coverGradient: 'from-emerald-600 to-teal-700',
    fileUrl: '',
    fileName: '',
    downloads: 0,
  },
  {
    id: 'seed-az-quran-meaning',
    title: 'Quranın Mənası — Əsas Surelər',
    author: 'Translation Committee',
    description: 'Quranın əsas surelərinin Azərbaycan dilinə tərcüməsi və qısa izahı. (Meaning of the Quran — key surahs translated into Azerbaijani.)',
    content: `<h1>Quranın Mənası</h1><h2>Əsas Surelərin Tərcüməsi</h2><hr/><h3>1. Əl-Fatihə (Açan)</h3><p>Məkkədə nazil olmuş, 7 ayədən ibarətdir.</p><blockquote dir="rtl"><p>بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ ۝ أَنَّ الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ ۝ الرَّحْمَٰنِ الرَّحِيمِ ۝ مَالِكِ يَوْمِ الدِّينِ ۝ إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ ۝ اهْدِنَا الصِّرَاطَ الْمُسْتَقِيمَ ۝ صِرَاطَ الَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ الْمَغْضُوبِ عَلَيْهِمْ وَلَا الضَّالِّينَ</p></blockquote><p><strong>Tərcümə:</strong> "Rəhman və Rəhim olan Allahın adı ilə. Həmd olsun Allaha — aləmlərin Rəbbinə! Rəhman və Rəhim olan, haqq-hesab gününün yiyəsinə! Biz yalnız Sənə ibadət edirik və yalnız Səndən kömək diləyirik! Bizi doğru yola yönəlt! Nemət verdiyin kəslərin yoluna — qəzəbə düçar olmuşların və azmışların yoluna deyil!"</p><h3>112. Əl-İxlas (Səmimi)</h3><p>"De ki: O, Allahdır — təkdir. Allah möhtacdır. Nə doğub, nə doğulub. Ona heç kim bərabər deyildir."</p><h3>Namaz Vacibdir</h3><p>Namaz, İslamın beş şərtindən biridir və gündə beş vaxt qılınır:</p><ul><li><strong>Sübh</strong> — dan yeri söküldükdən gün çıxana qədər</li><li><strong>Zöhr</strong> — gün batmağa meyl etdikdən sonra</li><li><strong>Əsr</strong> — Zöhrdən gün batana qədər</li><li><strong>Məğrib</strong> — gün batdıqdan sonra</li><li><strong>İşa</strong> — Məğribdən gecə ortasına qədər</li></ul>`,
    category: 'Quran Studies', pages: 95, language: 'Azeri', isFeatured: false, fileSize: 0,
    coverUrl: '', coverGradient: 'from-amber-600 to-orange-700',
    fileUrl: '',
    fileName: '',
    downloads: 0,
  },
  {
    id: 'seed-az-prophet-life',
    title: 'Peyğəmbərimizin Həyatı',
    author: 'Azerbaijani Islamic Committee',
    description: 'Hz. Məhəmməd (s.ə.s) peyğəmbərin həyatı, əxlaqı və çağırışı haqqında qısa məlumat. (Life of Prophet Muhammad — a brief account in Azerbaijani.)',
    content: `<h1>Peyğəmbərimizin Həyatı</h1><h2>Hz. Məhəmməd (s.ə.s)</h2><hr/><h3>Giriş</h3><p>Həzrət Məhəmməd (sallallahu əleyhi və səlləm) 570-ci ildə Məkkə şəhərində doğulmuşdur. Atası Abdullah, anası Amīnə idi. O, ərəblərin Qüreyş qəbiləsindən idi.</p><h3>Uşaqlıq və Gənclik</h3><p>Peyğəmbərimiz atasını uşaq ikən itirdi. Əmiləri Əbu Talib onu böyütdü. O, həmişə doğruluğu, əmanəti və əxlaqı ilə seçilirdi. Xalqı ona "əl-Əmin" (etibarlı) deyə çağırırdı.</p><h3>Peyğəmbərlik</h3><p>40 yaşında, Hira mağarasında ikən, ona ilk vəhy nazil oldu:</p><blockquote dir="rtl"><p>اقْرَأْ بِاسْمِ رَبِّكَ الَّذِي خَلَقَ</p></blockquote><p><em>"Yaradan Rəbbinin adı ilə oxu!"</em> (Əl-Əlaq 1)</p><h3>Əxlaqı</h3><p>Peyğəmbərimiz (s.ə.s) ən gözəl əxlaqa sahib idi. O, mərhəmətli, səbirli, comərd və bağışlayan idi. Allah Quranda buyurur:</p><blockquote><p>"Şübhəsiz ki, sən böyük əxlaq üstəsən." (Əl-Qələm 4)</p></blockquote><h3>Vəsiyyəti</h3><p>Vida həccində o, bütün müsəlmanlara belə vəsiyyət etdi:</p><blockquote><p>"İnsanların haqqını qoruyun. Qadınların haqqını qoruyun. Namazı qoruyun. Bir-birinizə qarşı mərhəmətli olun."</p></blockquote>`,
    category: 'Seerah', pages: 220, language: 'Azeri', isFeatured: true, fileSize: 0,
    coverUrl: '', coverGradient: 'from-sky-600 to-cyan-700',
    fileUrl: '',
    fileName: '',
    downloads: 0,
  },

  // ===== Georgian Books =====
  {
    id: 'seed-ka-islam-essentials',
    title: 'ისლამის საფუძვლები',
    author: 'სხვადასხვა მეცნიერები',
    description: 'ისლამის რელიგიის საფუძვლები — რწმენა, თაყვანისცემა და ზნეობის შესახებ ყოვლისმომცველი სახელმძღვანელო. (Essentials of Islam — a comprehensive guide on faith, worship, and ethics in Georgian.)',
    content: `<h1>ისლამის საფუძვლები</h1><h2>ყოვლისმომცველი სახელმძღვანელო</h2><p><em>რწმენა, თაყვანისცემა და ზნეობის შესახებ</em></p><hr/><h3>შესავალი</h3><p>ქება ღმერთს — სამყაროების უფალს. ჩვენ ვაქებთ მას, მას ვთხოვთ დახმარებას და ვთხოვთ მართლწყალობას.</p><blockquote dir="rtl"><p>بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</p></blockquote><p><em>"მოწყალე და შემბრალებელი ღმერთის სახელით."</em></p><h3>რწმენის პირობები</h3><p>ისლამში რწმენა ექვს პირობაზეა დაფუძნებული:</p><ol><li><strong>ღმერთის რწმენა</strong> — ერთი ღმერთის რწმენა</li><li><strong>ანგელოზების რწმენა</strong> — ღმერთის ანგელოზების რწმენა</li><li><strong>წიგნების რწმენა</strong> — თორა, ფსალმუნი, სახარება და ყურანის რწმენა</li><li><strong>წინასწარმეტყველთა რწმენა</strong> — ყველა წინასწარმეტყველის რწმენა</li><li><strong>აღსასრულის დღის რწმენა</strong> — აღდგომის დღის რწმენა</li><li><strong>წინასწარგანწყობის რწმენა</strong> — ყველაფერი ღმერთის ნებით ხდება</li></ol><h3>ისლამის ხუთი ბოძი</h3><ul><li><strong>შაჰადა</strong> — "მოწმობ, რომ არ არის ღმერთი გარდა ალლაჰისა და მოწმობ, რომ მუჰამედი არის მისი მოციქული"</li><li><strong>ლოცვა</strong> — დღეში ხუთჯერ ლოცვა</li><li><strong>მარხვა</strong> — რამადანის თვეში მარხვა</li><li><strong>ზაქათი</strong> — ქონების მეათედის მიცემა</li><li><strong>ჰაჯი</strong> — მათთვის, ვინც შეუძლია, მექაში მომლოცნელობა</li></ul><h3>ყოველდღიური ლოცვები</h3><p>დილით გაღვიძებისას წარმოსათქმელი ლოცვა:</p><blockquote dir="rtl"><p>الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا وَإِلَيْهِ النُّشُورُ</p></blockquote><p><em>"ქება ღმერთს, რომელმაც გვაცოცხლა ჩვენი სიკვდილის შემდეგ და მასთან არის დაბრუნება."</em></p>`,
    category: 'Aqeedah', pages: 180, language: 'Georgian', isFeatured: true, fileSize: 0,
    coverUrl: '', coverGradient: 'from-violet-600 to-purple-700',
    fileUrl: '',
    fileName: '',
    downloads: 0,
  },
  {
    id: 'seed-ka-quran-meaning',
    title: 'ყურანის მნიშვნელობა — მთავარი სურები',
    author: 'თარგმანის კომიტეტი',
    description: 'ყურანის მთავარი სურების ქართულ ენაზე თარგმანი და მოკლე განმარტება. (Meaning of the Quran — key surahs translated into Georgian.)',
    content: `<h1>ყურანის მნიშვნელობა</h1><h2>მთავარი სურების თარგმანი</h2><hr/><h3>1. ალ-ფატიჰა (გამხსნელი)</h3><p>მექაში გადმოვიდა, შედგება 7 აიათისგან.</p><blockquote dir="rtl"><p>بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ ۝ الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ ۝ الرَّحْمَٰنِ الرَّحِيمِ ۝ مَالِكِ يَوْمِ الدِّينِ ۝ إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ ۝ اهْدِنَا الصِّرَاطَ الْمُسْتَقِيمَ ۝ صِرَاطَ الَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ الْمَغْضُوبِ عَلَيْهِمْ وَلَا الضَّالِّينَ</p></blockquote><p><strong>თარგმანი:</strong> "მოწყალე და შემბრალებელი ღმერთის სახელით. ქება ღმერთს — სამყაროების უფალს! მოწყალე და შემბრალებელ, განსაკითხის დღის მბრძანებელს! მხოლოდ შენ გცავთ თაყვანს და მხოლოდ შენგან ვთხოვთ დახმარებას! გვაწარმოებინე სწორ გზაზე! იმ გზაზე, რომელზეც იმათ დაგისახევ, ვისაც მოწყალება მიეცი — არა იმათი, ვინც რისხვას დაიმსახურა და არა აცდენილებისა!"</p><h3>112. ალ-იხლას (წმინდა რწმენა)</h3><p>"თქვი: ის არის ღმერთი — ერთი. ღმერთი თავისუფალია. არ შობილა და არ შობია. მას არავინ უტოლდება."</p><h3>ლოცვა არის ვალდებულება</h3><p>ლოცვა ისლამის ხუთი ბოძიდან ერთ-ერთია და დღეში ხუთჯერ მიირთმევა:</p><ul><li><strong>განთიადი (ფაჯრი)</strong> — განთიადიდან მზის ამოსვლამდე</li><li><strong>შუადღე (ზუჰრი)</strong> — მზის დაშვების შემდეგ</li><li><strong>შუაგამოვა (ასრი)</strong> — ზუჰრიდან მზის ჩასვლამდე</li><li><strong>დაღმოსავლეთი (მაღრიბი)</strong> — მზის ჩასვლის შემდეგ</li><li><strong>ღამე (იშა)</strong> — მაღრიბიდან შუაღამემდე</li></ul>`,
    category: 'Quran Studies', pages: 95, language: 'Georgian', isFeatured: false, fileSize: 0,
    coverUrl: '', coverGradient: 'from-rose-600 to-pink-700',
    fileUrl: '',
    fileName: '',
    downloads: 0,
  },
  {
    id: 'seed-ka-prophet-life',
    title: 'ჩვენი წინასწარმეტყველის ცხოვრება',
    author: 'ქართული ისლამური კომიტეტი',
    description: 'ჰაზრათ მუჰამედის (მას მშვიდობა ეცვას) ცხოვრება, ზნეობა და მოწოდება. (Life of Prophet Muhammad — a brief account in Georgian.)',
    content: `<h1>ჩვენი წინასწარმეტყველის ცხოვრება</h1><h2>ჰაზრათ მუჰამედი (მას მშვიდობა ეცვას)</h2><hr/><h3>შესავალი</h3><p>ჰაზრათ მუჰამედი (სალალაჰუ ალეიჰი ვა სალამ) დაიბადა 570 წელს მექაში. მამამისი იყო აბდულა, დედა — ამინა. ის ყურეიშის ტომიდან იყო.</p><h3>ბავშვობა და ახალგაზრდობა</h3><p>ჩვენმა წინასწარმეტყველმა მამა ბავშვობაშივე დაკარგა. ბიძამისმა აბუ ტალიბმა გაზარდა. ის ყოველთვის გამოირჩეოდა სიმართლით, სანდოობით და ზნეობით. ხალხი მას "ალ-ამინ" (სანდო) ეძახდა.</p><h3>წინასწარმეტყველობა</h3><p>40 წლის ასაკში, ჰირას გამოქვაბულში მყოფს, მას პირველი გამოცხადება მოუვიდა:</p><blockquote dir="rtl"><p>اقْرَأْ بِاسْمِ رَبِّكَ الَّذِي خَلَقَ</p></blockquote><p><em>"წაიკითხე შენი უფლის სახელით, რომელმაც შექმნა!"</em> (ალ-ალაქ 1)</p><h3>ზნეობა</h3><p>ჩვენი წინასწარმეტყველი (მას მშვიდობა ეცვას) საუკეთესო ზნეობის მქონე იყო. ის მოწყალე, მოთმინებული, გულუხვი და მპატიჟებელი იყო. ღმერთი ყურანში ამბობს:</p><blockquote><p>"ნამდვილად შენ ხარ დიადი ზნეობის პატრონი." (ალ-ქალამი 4)</p></blockquote><h3>ანდერძი</h3><p>გამომშვიდობების ჰაჯში მან ყველა მუსლიმს ასე ანდერძი დაუტოვა:</p><blockquote><p>"დაიცავით ადამიანთა უფლებები. დაიცავით ქალთა უფლებები. დაიცავით ლოცვა. იყავით ერთმანეთის მიმართ მოწყალენი."</p></blockquote>`,
    category: 'Seerah', pages: 220, language: 'Georgian', isFeatured: true, fileSize: 0,
    coverUrl: '', coverGradient: 'from-emerald-600 to-teal-700',
    fileUrl: '',
    fileName: '',
    downloads: 0,
  },
];

export function getEbooksByCategory() {
  const cats = new Map<string, number>();
  for (const book of STATIC_EBOOKS) {
    cats.set(book.category, (cats.get(book.category) || 0) + 1);
  }
  return Array.from(cats.entries()).map(([name, count]) => ({ name, count }));
}
