// One-off: fill missing i18n keys in src/messages/*.json (compared to en.json).
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// src/messages/ relative to this script (scripts/../src/messages/)
const DIR = fileURLToPath(new URL('../src/messages/', import.meta.url));

const patches = {
  'ar.json': {
    'common.feedback': 'الملاحظات',
    'common.openApp': 'فتح التطبيق',
    'common.madeWithLove': 'صُنع بحُبّ للأمة ❤️',
    'nav.features': 'المميزات',
    'nav.howItWorks': 'كيف يعمل',
    'home.hero.scrollIndicator': 'استكشف',
    'home.cta.subtitle': 'ابدأ رحلتك الروحية اليوم',
    'contact.name': 'الاسم',
    'contact.email': 'البريد الإلكتروني',
    'contact.subject': 'الموضوع',
    'contact.message': 'الرسالة',
    'quran.description': 'اقرأ واستمع وادرس القرآن مع الترجمات والتفسير.',
  },
  'az.json': {
    'common.signIn': 'Daxil Ol',
    'home.cta.subtitle': 'Mənəvi səyahətinizə bu gün başlayın',
    'contact.name': 'Ad',
    'contact.email': 'E-poçt',
    'contact.subject': 'Mövzu',
    'contact.message': 'Mesaj',
  },
  'ka.json': {
    'common.signIn': 'შესვლა',
    'home.cta.subtitle': 'დაიწყეთ თქვენი სულიერი მოგზაურობა დღეს',
    'contact.name': 'სახელი',
    'contact.email': 'ელფოსტა',
    'contact.subject': 'სათაური',
    'contact.message': 'შეტყობინება',
    'quran.description': 'წაიკითხეთ, მოუსმინეთ და ისწავლეთ ყურანი თარგმანებითა და ტაფსირით.',
  },
  'ru.json': {
    'common.signIn': 'Войти',
    'home.cta.subtitle': 'Начните своё духовное путешествие сегодня',
    'contact.name': 'Имя',
    'contact.email': 'Эл. почта',
    'contact.subject': 'Тема',
    'contact.message': 'Сообщение',
    'quran.description': 'Читайте, слушайте и изучайте Коран с переводами и тафсиром.',
  },
  'tr.json': {
    'common.signIn': 'Giriş Yap',
    'common.feedback': 'Geri Bildirim',
    'common.openApp': 'Uygulamayı Aç',
    'common.madeWithLove': 'Ümmet için ❤️ ile yapıldı',
    'nav.features': 'Özellikler',
    'nav.howItWorks': 'Nasıl Çalışır',
    'home.hero.scrollIndicator': 'Keşfet',
    'home.cta.subtitle': 'Manevi yolculuğunuza bugün başlayın',
    'contact.name': 'Ad',
    'contact.email': 'E-posta',
    'contact.subject': 'Konu',
    'contact.message': 'Mesaj',
    'prayerTimes.description':
      'Bulunduğunuz yer için farklı hesaplama yöntemleriyle doğru namaz vakitleri.',
  },
};

for (const [file, entries] of Object.entries(patches)) {
  const path = DIR + file;
  const data = JSON.parse(readFileSync(path, 'utf8'));
  let added = 0;
  for (const [keyPath, value] of Object.entries(entries)) {
    const parts = keyPath.split('.');
    let node = data;
    for (const part of parts.slice(0, -1)) {
      if (node[part] == null) node[part] = {};
      node = node[part];
    }
    const leaf = parts.at(-1);
    if (node[leaf] == null || node[leaf] === '') {
      node[leaf] = value;
      added++;
    }
  }
  writeFileSync(path, JSON.stringify(data, null, 2) + '\n', 'utf8');
  console.log(`${file}: ${added} key(s) added`);
}
console.log('done');
