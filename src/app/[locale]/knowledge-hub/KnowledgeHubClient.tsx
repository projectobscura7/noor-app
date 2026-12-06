'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { ChevronRight, Search, HelpCircle, GraduationCap, BookOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Calendar } from 'lucide-react';

interface KnowledgeHubClientProps {
  locale: string;
  knowledgeHub: {
    title: string;
    subtitle: string;
    description: string;
    sections: Record<string, string>;
    popularArticles: string;
    mostRead: string;
    explore: string;
    viewAll: string;
    minRead: string;
    searchPlaceholder: string;
    sectionsDescriptions: Record<string, string>;
    learn: string;
    grow: string;
  };
}

const categories = [
  {
    id: 'guides',
    title: 'Guides',
    description: 'Step-by-step guides for using Noor effectively',
    icon: BookOpen,
    gradient: 'from-emerald-600 to-emerald-800',
    color: 'emerald',
  },
  {
    id: 'faq',
    title: 'FAQ',
    description: 'Frequently asked questions and troubleshooting',
    icon: HelpCircle,
    gradient: 'from-blue-600 to-blue-800',
    color: 'blue',
  },
  {
    id: 'tutorials',
    title: 'Tutorials',
    description: 'In-depth tutorials for advanced features',
    icon: GraduationCap,
    gradient: 'from-purple-600 to-purple-800',
    color: 'purple',
  },
];

const popularArticles = [
  { slug: 'getting-started-noor', category: 'guides', title: 'Getting Started with Noor', excerpt: 'Everything you need to know to set up and start using Noor for daily prayers, Quran reading, and more.', readTime: 8 },
  { slug: 'quran-reading-tips', category: 'guides', title: 'Quran Reading Tips for Beginners', excerpt: 'Learn how to improve your Quran recitation with Tajweed rules, translation options, and audio features.', readTime: 12 },
  { slug: 'prayer-times-setup', category: 'guides', title: 'Setting Up Accurate Prayer Times', excerpt: 'Configure calculation methods, notifications, and location settings for precise prayer times anywhere in the world.', readTime: 6 },
  { slug: 'offline-mode', category: 'faq', title: 'Using Noor Offline', excerpt: 'How to download Quran audio, translations, and content for offline use during travel or areas with poor connectivity.', readTime: 5 },
  { slug: 'tajweed-color-guide', category: 'guides', title: 'Understanding Tajweed Color Coding', excerpt: 'Complete guide to the Tajweed color system in Noor — Ghunna, Ikhfa, Idgham, Qalqalah, and more.', readTime: 10 },
  { slug: 'dhikr-counter-advanced', category: 'tutorials', title: 'Advanced Dhikr Counter Techniques', excerpt: 'Master the digital tasbih with custom counters, vibration feedback, and progress tracking for spiritual growth.', readTime: 7 },
];

export default function KnowledgeHubClient({ locale, knowledgeHub }: KnowledgeHubClientProps) {
  const tNav = useTranslations('nav') as any;
  const tCommon = useTranslations('common') as any;
  const t = knowledgeHub;

  return (
    <div className="min-h-screen safe-area-page bg-[#0C0A09]">
      {/* Hero */}
      <section className="relative py-20 sm:py-28 px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto text-center">
          <span className="inline-block px-3 py-1 text-sm font-medium text-emerald-400 bg-emerald-500/10 rounded-full mb-6">
            {t.title || 'Knowledge Hub'}
          </span>
          <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold text-foreground mb-6 leading-tight">
            {t.learn || 'Learn'} {' '}
            <span className="bg-gradient-to-r from-emerald-400 to-[#D4A574] bg-clip-text text-transparent">
              {t.grow || 'Grow'}
            </span>
          </h1>
          <p className="text-xl sm:text-2xl text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            {t.description || 'Comprehensive guides, FAQs, and tutorials to help you make the most of Noor.'}
          </p>
          
          {/* Search */}
          <div className="mt-10 max-w-xl mx-auto">
            <form className="flex gap-2" role="search">
              <label htmlFor="kb-search" className="sr-only">{t.searchPlaceholder || 'Search knowledge base'}</label>
              <div className="relative w-full flex-1">
                <Search className="absolute start-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <Input
                  id="kb-search"
                  placeholder={t.searchPlaceholder || 'Search guides, FAQs, tutorials...'}
                  className="ps-12 pe-4"
                />
              </div>
              <Button type="submit" className="whitespace-nowrap">
                {tCommon('search') || 'Search'}
              </Button>
            </form>
          </div>
        </div>
      </section>

      {/* Categories */}
      <section className="py-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-6xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {categories.map((cat) => (
              <Link key={cat.id} href={`/${locale}/${cat.id}`} className="group">
                <Card className="h-full overflow-hidden bg-white/5 border-white/10 hover:border-emerald-500/20 hover:bg-white/10 transition-all duration-300 relative">
                  <div className="absolute inset-0 bg-gradient-to-br opacity-0 group-hover:opacity-100 transition-opacity" style={{ background: cat.gradient }} />
                  <CardHeader className="relative z-10">
                    <div className={`inline-flex items-center justify-center w-14 h-14 rounded-xl bg-gradient-to-br ${cat.gradient} text-white mb-4 group-hover:scale-110 transition-transform`}>
                      <cat.icon className="w-7 h-7" />
                    </div>
                    <CardTitle className="text-2xl font-bold text-foreground">{t.sections[cat.id as keyof typeof t.sections] || cat.title}</CardTitle>
                  </CardHeader>
                  <CardContent className="relative z-10">
                    <p className="text-muted-foreground mb-6">{t.sectionsDescriptions?.[cat.id as keyof typeof t.sectionsDescriptions] || cat.description}</p>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-emerald-400 font-medium">
                        {t.explore || 'Explore'} {t.sections[cat.id as keyof typeof t.sections] || cat.title} →
                      </span>
                      <ChevronRight className="w-5 h-5 text-emerald-400 group-hover:translate-x-1 transition-transform" />
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Popular Articles */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 bg-white/3">
        <div className="max-w-6xl mx-auto">
          <div className="flex items-center justify-between mb-10">
            <div>
              <h2 className="text-3xl font-bold text-foreground">{t.popularArticles || 'Popular Articles'}</h2>
              <p className="text-muted-foreground mt-1">{t.mostRead || 'Most read guides and tutorials'}</p>
            </div>
            <Link href={`/${locale}/blog`} className="text-emerald-400 hover:text-emerald-300 text-sm font-medium flex items-center gap-1 transition-colors">
              {t.viewAll || 'View all articles'}
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {popularArticles.map((article) => (
              <Link key={article.slug} href={`/${locale}/${article.category}/${article.slug}`} className="group">
                <Card className="h-full overflow-hidden bg-white/5 border-white/10 hover:border-emerald-500/20 hover:bg-white/10 transition-all duration-300">
                  <CardHeader className="pb-3">
                    <div className="flex items-center gap-2 text-sm text-muted-foreground mb-3">
                      <Badge variant="outline" className="text-xs px-2 py-0.5">
                        {t.sections[article.category as keyof typeof t.sections] || article.category}
                      </Badge>
                    </div>
                    <CardTitle className="text-lg font-bold text-foreground line-clamp-2 group-hover:text-emerald-400 transition-colors">
                      {article.title}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground line-clamp-3 mb-4">
                      {article.excerpt}
                    </p>
                    <div className="flex items-center justify-between pt-4 border-t border-border/30">
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Calendar className="w-3.5 h-3.5" />
                        {article.readTime} {tCommon('minRead') || 'min read'}
                      </span>
                      <ChevronRight className="w-4 h-4 text-emerald-400 group-hover:translate-x-1 transition-transform opacity-0 group-hover:opacity-100" />
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}