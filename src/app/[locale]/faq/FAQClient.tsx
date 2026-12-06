'use client';

import Link from 'next/link';
import { format } from 'date-fns';
import { useTranslations } from 'next-intl';
import { usePathname } from '@/i18n/request';
import { useRouter, useSearchParams } from 'next/navigation';
import { Calendar, Clock, Tag, ChevronRight, Search, Filter, ArrowLeft, HelpCircle, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Pagination } from '@/components/ui/pagination';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';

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
  content: string;
  author: { id: string; name: string | null; image: string | null } | null;
}

interface FAQClientProps {
  locale: string;
  posts: Post[];
  allTags: string[];
  currentPage: number;
  totalPages: number;
  currentTag?: string;
  currentSearch?: string;
  baseUrl: string;
}

export default function FAQClient({ 
  locale, 
  posts, 
  allTags, 
  currentPage, 
  totalPages, 
  currentTag, 
  currentSearch, 
  baseUrl 
}: FAQClientProps) {
  const t = useTranslations('faq') as any;
  const tCommon = useTranslations('common') as any;
  const tNav = useTranslations('nav') as any;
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

  return (
    <div className="min-h-screen safe-area-page bg-[#0C0A09]">
      {/* Hero */}
      <section className="relative py-20 sm:py-28 px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto text-center">
          <Link 
            href={`/${locale}/knowledge-hub`} 
            className="inline-flex items-center gap-2 text-sm text-emerald-400 hover:text-emerald-300 mb-6 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            {tNav('knowledgeHub') || 'Knowledge Hub'}
          </Link>
          <span className="inline-block px-3 py-1 text-sm font-medium text-blue-400 bg-blue-500/10 rounded-full mb-6">
            FAQ
          </span>
          <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold text-foreground mb-6 leading-tight">
            {t.title || 'Frequently Asked Questions'}
          </h1>
          <p className="text-xl sm:text-2xl text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            {t.description || 'Find quick answers to common questions about Noor features, troubleshooting, and usage.'}
          </p>
          
          {/* Search & Filter */}
          <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
            <form onSubmit={handleSearch} className="flex gap-2 w-full sm:w-[400px]" role="search">
              <label htmlFor="faq-search" className="sr-only">{t.searchPlaceholder || 'Search FAQs'}</label>
              <div className="relative w-full">
                <Search className="absolute start-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <Input
                  id="faq-search"
                  name="search"
                  placeholder={t.searchPlaceholder || 'Search FAQs...'}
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
                  backgroundPosition: 'right 0.5rem center',
                  backgroundSize: '1rem',
                }}
              >
                <option value="all">{t.allTopics || 'All Topics'}</option>
                {allTags.map((tag) => (
                  <option key={tag} value={tag}>{tag}</option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </section>
      
      {/* FAQ Accordion List */}
      <section className="py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mx-auto">
          <div className="flex items-center justify-between mb-8">
            <h2 className="text-2xl font-bold text-foreground flex items-center gap-2">
              <HelpCircle className="w-6 h-6 text-blue-400" />
              {t.title || 'Frequently Asked Questions'}
            </h2>
            {currentTag && (
              <Badge variant="secondary" className="gap-1">
                <Tag className="w-3 h-3" />
                {t.filteredBy || 'Filtered by:'} {currentTag}
                <Link 
                  href={baseUrl} 
                  className="ml-2 text-xs hover:underline"
                >
                  {t.clear || 'Clear'}
                </Link>
              </Badge>
            )}
          </div>
          
          {posts.length === 0 ? (
            <div className="text-center py-20">
              <div className="w-16 h-16 rounded-full bg-blue-500/10 flex items-center justify-center mx-auto mb-6">
                <HelpCircle className="w-8 h-8 text-blue-400" />
              </div>
              <h2 className="text-2xl font-bold text-foreground mb-2">{t.noResults || 'No FAQs found'}</h2>
              <p className="text-muted-foreground mb-6">
                {currentSearch 
                  ? t.noResultsSearch({ search: currentSearch }) 
                  : currentTag 
                    ? t.noResultsTag({ tag: currentTag })
                    : t.noResultsYet || 'No FAQs published yet'}
              </p>
              <Link href={baseUrl} className="inline-flex items-center gap-2 text-blue-400 hover:text-blue-300 transition-colors">
                <ArrowLeft className="w-4 h-4" />
                {t.clearFilters || 'Clear filters'}
              </Link>
            </div>
          ) : (
            <>
              <Accordion type="single" collapsible className="w-full space-y-4">
                {posts.map((post) => (
                  <AccordionItem key={post.id} value={post.slug}>
                    <AccordionTrigger className="text-start px-0 py-4 font-semibold text-lg text-foreground hover:text-blue-400 transition-colors flex items-center justify-between">
                      <span>{post.title}</span>
                      <ChevronDown className="w-5 h-5 text-muted-foreground" />
                    </AccordionTrigger>
                    <AccordionContent className="px-0 pb-4">
                      <div className="prose prose-invert prose-sm max-w-none dark:prose-invert pt-4">
                        <div dangerouslySetInnerHTML={{ __html: post.content }} />
                      </div>
                      <div className="flex items-center justify-between pt-4 border-t border-border/30">
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          {post.tags.slice(0, 3).map((tag) => (
                            <Badge key={tag} variant="outline" className="text-xs px-2 py-0.5">
                              {tag}
                            </Badge>
                          ))}
                          {post.tags.length > 3 && (
                            <Badge variant="outline" className="text-xs px-2 py-0.5 text-muted-foreground">
                              +{post.tags.length - 3}
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5" />
                            {post.publishedAt ? format(new Date(post.publishedAt), 'MMM d, yyyy') : ''}
                          </span>
                          <Separator orientation="vertical" className="h-3" />
                          <span className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            {post.readingTime} {tCommon('minRead') || 'min read'}
                          </span>
                        </div>
                      </div>
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
              
              {/* Pagination */}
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
            </>
          )}
        </div>
      </section>
    </div>
  );
}