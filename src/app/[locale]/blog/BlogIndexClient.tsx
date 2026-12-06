'use client';

import Link from 'next/link';
import { format } from 'date-fns';
import { useTranslations } from 'next-intl';
import { Link as LocaleLink, usePathname } from '@/i18n/request';
import { useRouter, useSearchParams } from 'next/navigation';
import { Calendar, Clock, Tag, ArrowLeft, Search, Filter, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Pagination } from '@/components/ui/pagination';
import { CmsCoverImage } from '@/components/blog/cms-cover-image';

interface Post {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  coverImage: string | null;
  authorId: string;
  publishedAt: Date | string | null;
  tags: string[];
  readingTime: number;
  author: { id: string; name: string | null; image: string | null } | null;
}

interface BlogIndexClientProps {
  locale: string;
  posts: Post[];
  allTags: string[];
  currentPage: number;
  totalPages: number;
  currentTag?: string;
  currentSearch?: string;
  baseUrl: string;
}

export default function BlogIndexClient({ 
  locale, 
  posts, 
  allTags, 
  currentPage, 
  totalPages, 
  currentTag, 
  currentSearch, 
  baseUrl 
}: BlogIndexClientProps) {
  const t = useTranslations('blog') as any;
  const tCommon = useTranslations('common') as any;
  const tAuth = useTranslations('auth.register');
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const handleTagChange = (tag: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (tag === 'all') {
      params.delete('tag');
    } else {
      params.set('tag', tag);
    }
    params.delete('page');
    router.push(pathname + '?' + params.toString());
  };

  const handleSearch = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const search = formData.get('search') as string;
    const params = new URLSearchParams(searchParams.toString());
    if (search) {
      params.set('search', search);
    } else {
      params.delete('search');
    }
    params.delete('page');
    router.push(pathname + '?' + params.toString());
  };

  if (posts.length === 0) {
    return (
      <div className="min-h-screen safe-area-page bg-[#0C0A09]">
        <section className="relative py-20 sm:py-28 px-4 sm:px-6 lg:px-8">
          <div className="max-w-4xl mx-auto text-center">
            <span className="inline-block px-3 py-1 text-sm font-medium text-emerald-400 bg-emerald-500/10 rounded-full mb-6">
              Noor Blog
            </span>
            <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold text-foreground mb-6 leading-tight">
              {t('title', { defaultValue: 'Latest Articles & Insights' })}
            </h1>
            <p className="text-xl sm:text-2xl text-muted-foreground max-w-2xl mx-auto leading-relaxed">
              {t('description', { defaultValue: 'Quran reading tips, prayer time guides, Islamic lifestyle, and app updates from the Noor team.' })}
            </p>
          </div>
        </section>
        
        <section className="py-12 px-4 sm:px-6 lg:px-8">
          <div className="max-w-6xl mx-auto">
            <div className="text-center py-20">
              <div className="w-16 h-16 rounded-full bg-emerald-500/10 flex items-center justify-center mx-auto mb-6">
                <Search className="w-8 h-8 text-emerald-400" />
              </div>
              <h2 className="text-2xl font-bold text-foreground mb-2">{t('noArticles') || 'No articles found'}</h2>
              <p className="text-muted-foreground mb-6">
                {currentSearch 
                  ? t('noArticlesSearch', { search: currentSearch }) 
                  : currentTag 
                    ? t('noArticlesTag', { tag: currentTag })
                    : t('noArticlesYet') || 'No published articles yet'}
              </p>
              <Link href={baseUrl} className="inline-flex items-center gap-2 text-emerald-400 hover:text-emerald-300 transition-colors">
                <ArrowLeft className="w-4 h-4" />
                {t('clearFilters') || 'Clear filters'}
              </Link>
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="min-h-screen safe-area-page bg-[#0C0A09]">
      <section className="relative py-20 sm:py-28 px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto text-center">
          <span className="inline-block px-3 py-1 text-sm font-medium text-emerald-400 bg-emerald-500/10 rounded-full mb-6">
            Noor Blog
          </span>
          <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold text-foreground mb-6 leading-tight">
            {t('title', { defaultValue: 'Latest Articles & Insights' })}
          </h1>
          <p className="text-xl sm:text-2xl text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            {t('description', { defaultValue: 'Quran reading tips, prayer time guides, Islamic lifestyle, and app updates from the Noor team.' })}
          </p>
          
          <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
            <form onSubmit={handleSearch} className="flex gap-2 w-full sm:w-[400px]" role="search">
              <label htmlFor="blog-search" className="sr-only">{t('searchPlaceholder') || 'Search articles'}</label>
              <div className="relative w-full">
                <Search className="absolute start-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <Input
                  id="blog-search"
                  name="search"
                  placeholder={t('searchPlaceholder') || 'Search articles...'}
                  defaultValue={currentSearch}
                  className="ps-12 pe-4"
                />
              </div>
              <Button type="submit" className="whitespace-nowrap">
                {tCommon('search') || 'Search'}
              </Button>
            </form>
            
            <div className="flex items-center gap-2">
              <Filter className="w-5 h-5 text-muted-foreground" />
              <select
                defaultValue={currentTag || 'all'}
                onChange={(e) => handleTagChange(e.target.value)}
                className="bg-white/5 border border-white/10 rounded-lg px-4 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500/30 appearance-none bg-no-repeat bg-[position:right_0.5rem_center] pe-10 rtl:bg-[position:left_0.5rem_center]"
                style={{
                  backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%236b7280' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E")`,
                  backgroundSize: '1rem',
                }}
              >
                <option value="all">{t('allTopics') || 'All Topics'}</option>
                {allTags.map((tag) => (
                  <option key={tag} value={tag}>{tag}</option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </section>
      
      <section className="py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-6xl mx-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {posts.map((post) => (
              <Link key={post.id} href={`${baseUrl}/${post.slug}`} className="group">
                <Card className="h-full overflow-hidden bg-white/5 border-white/10 hover:border-emerald-500/20 hover:bg-white/10 transition-all duration-300">
                  {post.coverImage && (
                    <div className="relative aspect-video overflow-hidden">
                      <CmsCoverImage
                        src={post.coverImage}
                        alt={post.title}
                        className="object-cover transition-transform duration-500 group-hover:scale-105"
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                      />
                    </div>
                  )}
                  <CardContent className="p-5">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground mb-3">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        {post.publishedAt ? format(new Date(post.publishedAt), 'MMM d, yyyy') : 'Draft'}
                      </span>
                      <Separator orientation="vertical" className="h-3" />
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {post.readingTime} {tCommon('minRead') || 'min read'}
                      </span>
                    </div>
                    
                    <CardTitle className="text-lg font-bold text-foreground mb-2 line-clamp-2 group-hover:text-emerald-400 transition-colors">
                      {post.title}
                    </CardTitle>
                    
                    {post.excerpt && (
                      <p className="text-sm text-muted-foreground line-clamp-3 mb-4">
                        {post.excerpt}
                      </p>
                    )}
                    
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        {post.author?.image ? (
                          <img src={post.author.image} alt={post.author.name || ''} className="w-6 h-6 rounded-full" />
                        ) : (
                          <div className="w-6 h-6 rounded-full bg-emerald-100 dark:bg-emerald-500/10 flex items-center justify-center text-emerald-700 dark:text-emerald-400 text-xs font-semibold">
                            {post.author?.name?.charAt(0) || 'N'}
                          </div>
                        )}
                        <span className="truncate max-w-[120px]">{post.author?.name || 'Noor Team'}</span>
                      </div>
                      
                      <div className="flex items-center gap-1">
                        {post.tags.slice(0, 2).map((tag) => (
                          <Badge key={tag} variant="outline" className="text-xs px-2 py-0.5">
                            {tag}
                          </Badge>
                        ))}
                        {post.tags.length > 2 && (
                          <Badge variant="outline" className="text-xs px-2 py-0.5 text-muted-foreground">
                            +{post.tags.length - 2}
                          </Badge>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
          
          {totalPages > 1 && (
            <div className="mt-12 flex items-center justify-center gap-2">
              <Pagination
                currentPage={currentPage}
                totalPages={totalPages}
                baseUrl={baseUrl}
                searchParams={{ tag: currentTag, search: currentSearch }}
              />
            </div>
          )}
        </div>
      </section>
      
      <section className="py-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mx-auto text-center">
          <div className="rounded-3xl bg-gradient-to-br from-emerald-900/30 to-emerald-950/30 border border-emerald-500/20 p-10 sm:p-16">
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground mb-4">
              {t('stayUpdated') || 'Stay Updated'}
            </h2>
            <p className="text-lg text-muted-foreground mb-8 max-w-xl mx-auto">
              {t('newsletterDescription') || 'Get the latest articles, guides, and app updates delivered to your inbox.'}
            </p>
            <form className="flex flex-col sm:flex-row items-center justify-center gap-4 max-w-md mx-auto">
              <Input
                type="email"
                placeholder="your@email.com"
                className="flex-1"
                required
              />
              <Button className="whitespace-nowrap">
                {tCommon('subscribe') || 'Subscribe'}
              </Button>
            </form>
            <p className="text-sm text-muted-foreground mt-4">
              No spam. Unsubscribe anytime.{' '}
              <LocaleLink href="/privacy" className="underline hover:text-emerald-400">
                {tAuth('privacyPolicy')}
              </LocaleLink>
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}