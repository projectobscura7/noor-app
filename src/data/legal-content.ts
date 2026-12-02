import type { Locale } from '@/i18n/routing';

export interface LegalSection {
  heading: string;
  body: string[];
}

export interface LegalDocument {
  title: string;
  description: string;
  updated: string;
  intro: string;
  sections: LegalSection[];
}

export interface LegalUi {
  backHome: string;
  lastUpdated: string;
  language: string;
}

export const LEGAL_UI: Record<Locale, LegalUi> = {
  en: { backHome: 'Back to home', lastUpdated: 'Last updated', language: 'Language' },
  ru: { backHome: 'На главную', lastUpdated: 'Обновлено', language: 'Язык' },
  ar: { backHome: 'العودة إلى الرئيسية', lastUpdated: 'آخر تحديث', language: 'اللغة' },
};

const CONTACT_HINT: Record<Locale, string> = {
  en: 'Questions about this document can be sent through the contact page.',
  ru: 'Вопросы по этому документу можно отправить через страницу контактов.',
  ar: 'يمكن إرسال الأسئلة حول هذا المستند عبر صفحة الاتصال.',
};

export const LEGAL_CONTENT: Record<Locale, { terms: LegalDocument; privacy: LegalDocument }> = {
  en: {
    terms: {
      title: 'Terms of Service',
      description: 'The rules for using Noor.',
      updated: 'December 2, 2026',
      intro:
        'By using Noor you agree to these terms. If you do not agree, please do not use the service.',
      sections: [
        {
          heading: 'The service',
          body: [
            'Noor is a free Islamic companion application offering prayer times, Quran reading and audio, dhikr, Qibla direction, an ebook library and related tools. The service is provided as-is and may change, improve or be discontinued over time.',
          ],
        },
        {
          heading: 'Your account',
          body: [
            'You are responsible for keeping your credentials secure and for activity under your account. Provide accurate information and only use the service if you can legally consent in your jurisdiction. You can delete your account at any time from the account page.',
          ],
        },
        {
          heading: 'Acceptable use',
          body: [
            'Do not attempt unauthorized access, disrupt or overload the service, scrape it in ways that degrade availability, upload malware, harass others, or use it for unlawful purposes. Automated requests must respect the published rate limits.',
          ],
        },
        {
          heading: 'Content and third parties',
          body: [
            'Quran text, translations and recitations are provided by third-party sources and remain subject to their rights. Calculated prayer times may differ from local mosque schedules. Ebook content belongs to its respective authors and publishers.',
            'The service may link to external websites. We are not responsible for their content or practices.',
          ],
        },
        {
          heading: 'Availability and warranties',
          body: [
            'The service is provided without warranties of any kind. Offline features depend on your device, browser and cached data. We may suspend the service for maintenance or security reasons.',
          ],
        },
        {
          heading: 'Limitation of liability',
          body: [
            'To the maximum extent permitted by law, Noor and its contributors are not liable for indirect, incidental or consequential damages arising from your use of the service.',
          ],
        },
        {
          heading: 'Changes and contact',
          body: [
            'We may update these terms; continued use after an update means you accept the revised terms.',
            CONTACT_HINT.en,
          ],
        },
      ],
    },
    privacy: {
      title: 'Privacy Policy',
      description: 'What Noor stores and why.',
      updated: 'December 2, 2026',
      intro:
        'Noor is built around privacy: analytics is off unless an administrator enables it, and your worship data is only used to provide the features you ask for.',
      sections: [
        {
          heading: 'What we collect',
          body: [
            'Account details you provide (email, name, optional avatar, sign-in provider) and the content you create: bookmarks, notes, collections, prayer logs, dhikr sessions, reading progress and preferences.',
            'For security we process request metadata such as IP address and user agent, and a signed anonymous device identifier that scopes data saved before you sign in.',
          ],
        },
        {
          heading: 'How we use it',
          body: [
            'Data is used to authenticate you, sync your content across devices, enforce rate limits, send verification and password-reset emails, and diagnose failures. We do not sell personal data.',
          ],
        },
        {
          heading: 'Where it is stored',
          body: [
            'Account data is stored in a PostgreSQL database operated for Noor. Some data (locale, bookmarks, prayer logs, dhikr sessions and cached translations) is also stored in your browser’s local storage so the app works offline.',
            'Session cookies keep you signed in; a signed anonymous-device cookie scopes data before sign-in.',
          ],
        },
        {
          heading: 'Sharing',
          body: [
            'We use processors for hosting, transactional email delivery and error monitoring when configured. Quran text and audio are requested from third-party CDNs. These providers receive only what is necessary to perform their function.',
          ],
        },
        {
          heading: 'Analytics',
          body: [
            'Product analytics is disabled by default and only runs when an administrator explicitly enables it. When enabled, page paths are sent without query strings or fragments, and users are identified by an opaque id — never by email or name.',
          ],
        },
        {
          heading: 'Retention and deletion',
          body: [
            'Account deletion removes your user data from the database. Local data can be cleared from the app settings or by clearing site data in your browser. Backups expire on a rolling schedule.',
          ],
        },
        {
          heading: 'Your rights',
          body: [
            'You can access, correct, export or delete your data from the account page, or by contacting us.',
            CONTACT_HINT.en,
          ],
        },
      ],
    },
  },
  ru: {
    terms: {
      title: 'Условия использования',
      description: 'Правила использования Noor.',
      updated: '2 декабря 2026 г.',
      intro:
        'Используя Noor, вы соглашаетесь с этими условиями. Если вы не согласны, пожалуйста, не пользуйтесь сервисом.',
      sections: [
        {
          heading: 'Сервис',
          body: [
            'Noor — бесплатное исламское приложение: время намаза, чтение и аудио Корана, зикр, направление киблы, библиотека книг и связанные инструменты. Сервис предоставляется «как есть» и может меняться, улучшаться или быть прекращён.',
          ],
        },
        {
          heading: 'Ваш аккаунт',
          body: [
            'Вы отвечаете за сохранность учётных данных и за действия в своём аккаунте. Указывайте достоверные сведения и пользуйтесь сервисом только если можете законно дать согласие в своей юрисдикции. Аккаунт можно удалить в любой момент на странице аккаунта.',
          ],
        },
        {
          heading: 'Допустимое использование',
          body: [
            'Запрещены несанкционированный доступ, нарушение или перегрузка сервиса, парсинг, ухудшающий доступность, загрузка вредоносного кода, преследование других и незаконные цели. Автоматические запросы должны соблюдать опубликованные ограничения.',
          ],
        },
        {
          heading: 'Контент и третьи стороны',
          body: [
            'Текст Корана, переводы и чтение предоставлены третьими сторонами и остаются под их правами. Рассчитанное время намаза может отличаться от расписания местной мечети. Права на книги принадлежат их авторам и издателям.',
            'Сервис может ссылаться на внешние сайты. Мы не отвечаем за их содержание и практики.',
          ],
        },
        {
          heading: 'Доступность и гарантии',
          body: [
            'Сервис предоставляется без каких-либо гарантий. Офлайн-функции зависят от устройства, браузера и кэша. Мы можем приостанавливать сервис для обслуживания или безопасности.',
          ],
        },
        {
          heading: 'Ограничение ответственности',
          body: [
            'В максимально допустимой законом степени Noor и его участники не несут ответственности за косвенные, случайные или последующие убытки, связанные с использованием сервиса.',
          ],
        },
        {
          heading: 'Изменения и контакты',
          body: [
            'Мы можем обновлять эти условия; продолжение использования после обновления означает согласие с новой редакцией.',
            CONTACT_HINT.ru,
          ],
        },
      ],
    },
    privacy: {
      title: 'Политика конфиденциальности',
      description: 'Какие данные хранит Noor и зачем.',
      updated: '2 декабря 2026 г.',
      intro:
        'Noor создан с уважением к приватности: аналитика выключена, пока администратор её не включит, а данные поклонения используются только для запрошенных вами функций.',
      sections: [
        {
          heading: 'Какие данные мы собираем',
          body: [
            'Данные аккаунта (email, имя, необязательный аватар, способ входа) и создаваемый вами контент: закладки, заметки, коллекции, журнал намазов, сессии зикра, прогресс чтения и настройки.',
            'Для безопасности мы обрабатываем метаданные запроса (IP-адрес, user agent) и подписанный анонимный идентификатор устройства, который привязывает данные, сохранённые до входа.',
          ],
        },
        {
          heading: 'Как мы их используем',
          body: [
            'Данные используются для входа, синхронизации между устройствами, ограничения частоты запросов, отправки писем подтверждения и сброса пароля, а также диагностики сбоев. Мы не продаём персональные данные.',
          ],
        },
        {
          heading: 'Где они хранятся',
          body: [
            'Данные аккаунта хранятся в PostgreSQL, эксплуатируемой для Noor. Часть данных (язык, закладки, журнал намазов, сессии зикра и кэш переводов) также хранится в localStorage браузера, чтобы приложение работало офлайн.',
            'Сессионные cookie сохраняют вход; подписанная cookie анонимного устройства привязывает данные до входа.',
          ],
        },
        {
          heading: 'Передача',
          body: [
            'Мы используем обработчиков для хостинга, транзакционной почты и мониторинга ошибок, когда они настроены. Текст и аудио Корана запрашиваются с CDN третьих сторон. Эти провайдеры получают только необходимые данные.',
          ],
        },
        {
          heading: 'Аналитика',
          body: [
            'Продуктовая аналитика по умолчанию отключена и работает только после явного включения администратором. Когда она включена, передаются только пути страниц без query-строк и фрагментов, а пользователи идентифицируются непрозрачным id — без email и имени.',
          ],
        },
        {
          heading: 'Хранение и удаление',
          body: [
            'Удаление аккаунта удаляет ваши данные из базы. Локальные данные можно очистить в настройках приложения или в настройках сайта браузера. Резервные копии истекают по расписанию.',
          ],
        },
        {
          heading: 'Ваши права',
          body: [
            'Вы можете просматривать, исправлять, экспортировать и удалять свои данные на странице аккаунта или связавшись с нами.',
            CONTACT_HINT.ru,
          ],
        },
      ],
    },
  },
  ar: {
    terms: {
      title: 'شروط الخدمة',
      description: 'قواعد استخدام نور.',
      updated: '2 ديسمبر 2026',
      intro:
        'باستخدامك نور فإنك توافق على هذه الشروط. إذا لم توافق، يرجى عدم استخدام الخدمة.',
      sections: [
        {
          heading: 'الخدمة',
          body: [
            'نور تطبيق إسلامي مجاني يقدّم أوقات الصلاة وقراءة القرآن والصوت والذكر واتجاه القبلة ومكتبة كتب وأدوات ذات صلة. تُقدَّم الخدمة كما هي وقد تتغير أو تتحسن أو تتوقف بمرور الوقت.',
          ],
        },
        {
          heading: 'حسابك',
          body: [
            'أنت مسؤول عن حماية بيانات الدخول وعن النشاط في حسابك. قدّم معلومات دقيقة ولا تستخدم الخدمة إلا إذا كنت قادرًا قانونًا على الموافقة في ولايتك القضائية. يمكنك حذف حسابك في أي وقت من صفحة الحساب.',
          ],
        },
        {
          heading: 'الاستخدام المقبول',
          body: [
            'يُمنع الوصول غير المصرح به أو تعطيل الخدمة أو إثقالها أو استخراج البيانات بما يضر بالتوافر أو رفع برمجيات خبيثة أو مضايقة الآخرين أو الاستخدام غير القانوني. يجب أن تحترم الطلبات الآلية حدود المعدل المنشورة.',
          ],
        },
        {
          heading: 'المحتوى والأطراف الثالثة',
          body: [
            'نص القرآن والترجمات والتلاوات مقدَّمة من مصادر خارجية وتبقى خاضعة لحقوقها. قد تختلف أوقات الصلاة المحسوبة عن جداول المسجد المحلي. حقوق كتب المكتبة تعود لمؤلفيها وناشريها.',
            'قد ترتبط الخدمة بمواقع خارجية، ونحن غير مسؤولين عن محتواها أو ممارساتها.',
          ],
        },
        {
          heading: 'التوافر والضمانات',
          body: [
            'تُقدَّم الخدمة دون أي ضمانات. تعتمد الميزات دون اتصال على جهازك ومتصفحك والبيانات المخزّنة مؤقتًا. قد نوقف الخدمة لأسباب الصيانة أو الأمان.',
          ],
        },
        {
          heading: 'حدود المسؤولية',
          body: [
            'إلى أقصى حد يسمح به القانون، لا يتحمل نور والمساهمون فيه المسؤولية عن أي أضرار غير مباشرة أو عرضية أو تبعية ناشئة عن استخدامك للخدمة.',
          ],
        },
        {
          heading: 'التغييرات والتواصل',
          body: [
            'قد نحدّث هذه الشروط؛ واستمرارك في الاستخدام بعد التحديث يعني قبولك للشروط المعدّلة.',
            CONTACT_HINT.ar,
          ],
        },
      ],
    },
    privacy: {
      title: 'سياسة الخصوصية',
      description: 'ما يخزّنه نور ولماذا.',
      updated: '2 ديسمبر 2026',
      intro:
        'صُمم نور حول الخصوصية: التحليلات معطّلة ما لم يفعّلها المسؤول، ولا تُستخدم بيانات عبادتك إلا لتقديم الميزات التي تطلبها.',
      sections: [
        {
          heading: 'ما نجمعه',
          body: [
            'بيانات الحساب التي تقدّمها (البريد والاسم والصورة الاختيارية ومزوّد الدخول) والمحتوى الذي تنشئه: العلامات والملاحظات والمجموعات وسجل الصلاة وجلسات الذكر وتقدم القراءة والتفضيلات.',
            'وللأمان نعالج بيانات الطلب مثل عنوان IP ومعرّف المتصفح، ومعرّف جهاز مجهول موقّع يربط البيانات المحفوظة قبل تسجيل الدخول.',
          ],
        },
        {
          heading: 'كيف نستخدمها',
          body: [
            'تُستخدم البيانات لتسجيل دخولك ومزامنة محتواك بين الأجهزة وتطبيق حدود المعدل وإرسال رسائل التحقق وإعادة تعيين كلمة المرور وتشخيص الأعطال. نحن لا نبيع البيانات الشخصية.',
          ],
        },
        {
          heading: 'أين تُخزَّن',
          body: [
            'تُخزَّن بيانات الحساب في قاعدة بيانات PostgreSQL المشغّلة لنور. كما تُخزَّن بعض البيانات (اللغة والعلامات وسجل الصلاة وجلسات الذكر وترجمات مخزّنة) في التخزين المحلي لمتصفحك ليعمل التطبيق دون اتصال.',
            'تحافظ ملفات تعريف الجلسة على تسجيل الدخول، وملف تعريف جهاز مجهول موقّع يربط البيانات قبل تسجيل الدخول.',
          ],
        },
        {
          heading: 'المشاركة',
          body: [
            'نستخدم مزوّدي خدمات للاستضافة والبريد المعاملاتي ومراقبة الأخطاء عند إعدادها. يُطلب نص القرآن والصوت من شبكات CDN خارجية. لا يتلقى هؤلاء إلا ما يلزم لأداء وظيفتهم.',
          ],
        },
        {
          heading: 'التحليلات',
          body: [
            'تحليلات المنتج معطّلة افتراضيًا ولا تعمل إلا عندما يفعّلها المسؤول صراحةً. عند التفعيل تُرسل مسارات الصفحات دون سلاسل استعلام أو أجزاء، ويُعرَّف المستخدمون بمعرّف غير شفّاف — دون بريد أو اسم.',
          ],
        },
        {
          heading: 'الاحتفاظ والحذف',
          body: [
            'حذف الحساب يزيل بياناتك من قاعدة البيانات. يمكن مسح البيانات المحلية من إعدادات التطبيق أو من بيانات الموقع في المتصفح. تنتهي صلاحية النسخ الاحتياطية وفق جدول متجدد.',
          ],
        },
        {
          heading: 'حقوقك',
          body: [
            'يمكنك الوصول إلى بياناتك وتصحيحها وتصديرها وحذفها من صفحة الحساب أو بالتواصل معنا.',
            CONTACT_HINT.ar,
          ],
        },
      ],
    },
  },
};
