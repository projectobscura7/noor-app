'use client';

import { useState, useEffect, useCallback } from 'react';
import { useT } from '@/lib/i18n';

interface ContentItem {
  key: string;
  /** JSONB since the P3 migration — strings, arrays, objects, numbers, booleans. */
  value: unknown;
  type: string;
  section: string;
}

interface ParsedContent {
  value: any;
  type: 'string' | 'number' | 'boolean' | 'json' | 'html' | 'array' | 'object';
}

function parseContentValue(rawValue: unknown, declaredType: string): ParsedContent {
  if (rawValue === null || rawValue === undefined) {
    return { value: '', type: 'string' };
  }
  // Native JSON values (post-P3 SiteContent.value is JSONB).
  if (Array.isArray(rawValue)) return { value: rawValue, type: 'array' };
  if (typeof rawValue === 'object') return { value: rawValue, type: 'object' };
  if (typeof rawValue === 'number') return { value: rawValue, type: 'number' };
  if (typeof rawValue === 'boolean') return { value: rawValue, type: 'boolean' };

  const raw = String(rawValue);
  if (raw === '') return { value: '', type: 'string' };

  switch (declaredType) {
    case 'number': {
      const n = Number(raw);
      return Number.isFinite(n) ? { value: n, type: 'number' } : { value: raw, type: 'string' };
    }
    case 'boolean':
      return { value: raw === 'true', type: 'boolean' };
    case 'json':
    case 'array':
    case 'object':
      try {
        const parsed = JSON.parse(raw);
        const type = Array.isArray(parsed)
          ? 'array'
          : parsed !== null && typeof parsed === 'object'
            ? 'object'
            : typeof parsed === 'number'
              ? 'number'
              : typeof parsed === 'boolean'
                ? 'boolean'
                : 'string';
        return { value: parsed, type } as ParsedContent;
      } catch {
        return { value: raw, type: 'string' };
      }
    case 'html':
      return { value: raw, type: 'html' };
    default:
      return { value: raw, type: 'string' };
  }
}

function getDefaultContent(): Record<string, any> {
  return {
    hero_title: 'Noor — Your Islamic Companion',
    hero_subtitle: 'Prayer times, Quran, Dhikr, Qibla & more',
    hero_description: 'Quran reading with translations, prayer times, dhikr counter, Qibla compass, and a curated Islamic library — all in one beautifully crafted app.',
    hero_cta_primary: 'Get Started Free',
    hero_cta_secondary: 'Open App',
    hero_bismillah: 'بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ',
    hero_tagline: 'Your Complete Islamic Companion',
    hero_tagline_ar: 'رفيقك الإسلامي الشامل',
    hero_description_ar: 'قراءة القرآن مع الترجمات، أوقات الصلاة، عداد الذكر، بوصلة القبلة، ومكتبة إسلامية منقاة — كل ذلك في تطبيق واحد مصمم بعناية.',

    features_title: 'Everything You Need',
    features_subtitle: 'Powerful features designed for your spiritual journey',
    features_description: 'From prayer tracking to Quran reading, Noor provides all the tools you need in one place.',
    features_arabic: 'كل ما تحتاجه في مكان واحد',
    features_list: [],

    how_title: 'How It Works',
    how_subtitle: 'Get started in three simple steps',
    how_description: 'Noor makes it easy to integrate Islamic practices into your daily routine.',
    how_arabic: 'ابدأ في ثوانٍ — لا حاجة لمتجر التطبيقات',
    how_steps: [],

    screenshots_title: 'Beautiful Design, Powerful Features',
    screenshots_subtitle: 'Every screen crafted with care for the best experience',
    screenshots_arabic: 'كل شاشة صُممت بعناية لأفضل تجربة',
    screenshots_list: [],

    stats_title: 'The Numbers',
    stats_subtitle: 'The Holy Quran at a Glance',
    stats_arabic: 'القرآن الكريم في نظرة واحدة',
    stats_list: [],

    faq_title: 'Frequently Asked Questions',
    faq_subtitle: 'Find answers to common questions',
    faq_arabic: 'كل ما تحتاج معرفته',
    faqs_list: [],

    cta_title: 'Ready to Begin Your Journey?',
    cta_subtitle: 'Start your spiritual journey today with Noor',
    cta_arabic: 'هل أنت مستعد لبدء رحلتك؟',
    cta_description: 'Start your spiritual journey today with Noor. Read the Quran, track your prayers, and grow closer to Allah — all from one beautifully crafted app.',
    cta_description_ar: 'ابدأ رحلتك الروحية اليوم مع نور. اقرأ القرآن، تتبع صلاتك، واقترب من الله — كل ذلك من تطبيق واحد مصمم بجمال.',
    cta_primary: 'Get Started Free',
    cta_secondary: 'Sign In',
    cta_primary_ar: 'ابدأ مجاناً',

    footer_text: 'Made with ❤️ for the Ummah',
    footer_description: 'Your complete Islamic companion — prayer, Quran, dhikr, and more.',
    footer_arabic: 'صنع بحب للأمة',
    footer_description_ar: 'رفيقك الإسلامي الشامل — الصلاة، القرآن، الذكر، وأكثر.',

    nav_links: [],
    social_links: [],
    social_links_footer: [],

    site_name: 'Noor',
    site_tagline: 'Your Islamic Companion',
    site_description: 'Prayer times, Quran, Dhikr, Qibla, and a curated Islamic ebook library — all in one beautiful app.',

    download_zip_url: '/noor-app.zip',
    download_zip_label: 'Download ZIP',
  };
}

export function useLandingContent() {
  const [content, setContent] = useState<Record<string, any>>({});
  const [contentTypes, setContentTypes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const t = useT();

  const fetchContent = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      // Public endpoint — /api/admin/content requires an admin token and
      // answered 401 for every visitor.
      // The endpoint sends max-age/s-maxage; let the browser reuse it.
      const res = await fetch('/api/content');

      if (!res.ok) {
        throw new Error(`Content request failed (${res.status})`);
      }

      const data = await res.json();
      if (Array.isArray(data)) {
        const contentMap: Record<string, any> = {};
        const typeMap: Record<string, string> = {};
        data.forEach((item: ContentItem) => {
          const parsed = parseContentValue(item.value, item.type);
          contentMap[item.key] = parsed.value;
          typeMap[item.key] = parsed.type;
        });
        setContent(contentMap);
        setContentTypes(typeMap);
      } else {
        setContent({});
        setContentTypes({});
      }
    } catch (err) {
      console.error('Failed to fetch landing content:', err);
      setContent({});
      setContentTypes({});
      setError('Failed to load content');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchContent();
  }, [fetchContent]);

  const getContent = useCallback((key: string, fallback?: string) => {
    const value = content[key];
    if (value !== undefined && value !== null && value !== '') {
      return String(value);
    }
    const i18nKey = `landing.${key}`;
    try {
      const translated = t(i18nKey);
      if (translated !== i18nKey) return translated;
    } catch {
      // Ignore translation errors
    }
    return content[key] || fallback || '';
  }, [content]);

  const getArrayContent = useCallback((key: string, fallback: any[] = []) => {
    const value = content[key];
    if (value) {
      try {
        if (typeof value === 'string') {
          return JSON.parse(value);
        }
        if (Array.isArray(value)) {
          return value;
        }
      } catch (e) {
        console.warn(`Failed to parse array content for key: ${key}`, e);
      }
    }
    return fallback;
  }, [content]);

  const getObjectContent = useCallback((key: string, fallback: Record<string, any> = {}) => {
    const value = content[key];
    if (value) {
      try {
        if (typeof value === 'string') {
          return JSON.parse(value);
        }
        if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
          return value;
        }
      } catch (e) {
        console.warn(`Failed to parse object content for key: ${key}`, e);
      }
    }
    return fallback;
  }, [content]);

  const getHtmlContent = useCallback((key: string, fallback?: string) => {
    const value = content[key];
    const type = contentTypes[key];
    if (value && (type === 'html' || type === 'string')) {
      return { __html: String(value) };
    }
    return fallback ? { __html: fallback } : { __html: '' };
  }, [content, contentTypes]);

  const getRawContent = useCallback((key: string) => {
    return {
      value: content[key],
      type: contentTypes[key] || 'string',
      isEmpty: content[key] === undefined || content[key] === null || content[key] === '',
    };
  }, [content, contentTypes]);

  const getNumberContent = useCallback((key: string, fallback: number = 0) => {
    const value = content[key];
    const type = contentTypes[key];
    if (type === 'number' && typeof value === 'number') {
      return value;
    }
    if (typeof value === 'string') {
      const parsed = Number(value);
      return isNaN(parsed) ? fallback : parsed;
    }
    return fallback;
  }, [content, contentTypes]);

  const getBooleanContent = useCallback((key: string, fallback: boolean = false) => {
    const value = content[key];
    const type = contentTypes[key];
    if (type === 'boolean' && typeof value === 'boolean') {
      return value;
    }
    if (typeof value === 'string') {
      return value === 'true';
    }
    return fallback;
  }, [content, contentTypes]);

  const refetch = useCallback(() => {
    fetchContent();
  }, [fetchContent]);

  return {
    content,
    contentTypes,
    loading,
    error,
    getContent,
    getArrayContent,
    getObjectContent,
    getHtmlContent,
    getRawContent,
    getNumberContent,
    getBooleanContent,
    refetch,
    isEmpty: Object.keys(content).length === 0,
  };
}