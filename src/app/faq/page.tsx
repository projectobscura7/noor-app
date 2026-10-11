import { Metadata } from 'next';
import Link from 'next/link';
import { format } from 'date-fns';
import { Calendar, Clock, Tag, ChevronRight, Search, Filter, ArrowLeft, HelpCircle, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Pagination } from '@/components/ui/pagination';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';

interface FAQPageProps {
  searchParams: Promise<{ page?: string; tag?: string; search?: string }>;
}

export async function getFAQs(tag?: string, search?: string) {
  const { getDb } = await import('@/lib/db');
  const db = getDb();
  try {
    const where: any = {
      status: 'PUBLISHED',
      publishedAt: { lte: new Date() },
    };
    
    if (tag) {
      where.tags = { has: tag };
    }
    
    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { excerpt: { contains: search, mode: 'insensitive' } },
        { content: { contains: search, mode: 'insensitive' } },
        { tags: { has: search } },
      ];
    }
    
    const posts = await db.blogPost.findMany({
      where,
      orderBy: { publishedAt: 'desc' },
      select: {
        id: true,
        slug: true,
        title: true,
        excerpt: true,
        coverImage: true,
        authorId: true,
        publishedAt: true,
        tags: true,
        readingTime: true,
        content: true,
        author: { select: { id: true, name: true, image: true } },
      },
    });
    return posts;
  } catch {
    return [];
  }
}

export async function getAllTags() {
  const { getDb } = await import('@/lib/db');
  const db = getDb();
  try {
    const posts = await db.blogPost.findMany({
      where: {
        status: 'PUBLISHED',
        publishedAt: { lte: new Date() },
      },
      select: { tags: true },
    });
    const allTags = new Set<string>();
    posts.forEach(post => post.tags.forEach(tag => allTags.add(tag)));
    return Array.from(allTags).sort();
  } catch {
    return [];
  }
}

const POSTS_PER_PAGE = 9;

export const metadata: Metadata = {
  title: 'FAQ — Noor',
  description: 'Frequently asked questions about Noor. Find answers to common questions about prayer times, Quran reading, offline mode, and more.',
};

export default async function FAQPage({ searchParams }: { searchParams: Promise<{ page?: string; tag?: string; search?: string }> }) {
  const params = await searchParams;
  const page = parseInt(params.page || '1', 10);
  const tag = params.tag;
  const search = params.search;
  
  const [allPosts, allTags] = await Promise.all([
    getFAQs(tag, search),
    getAllTags(),
  ]);
  
  const totalPages = Math.ceil(allPosts.length / POSTS_PER_PAGE);
  const paginatedPosts = allPosts.slice((page - 1) * POSTS_PER_PAGE, page * POSTS_PER_PAGE);
  
  return (
    <div className="min-h-screen bg-[#0C0A09]">
      {/* Hero */}
      <section className="relative py-20 sm:py-28 px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto text-center">
          <Link 
            href="/knowledge-hub" 
            className="inline-flex items-center gap-2 text-sm text-emerald-400 hover:text-emerald-300 mb-6 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Knowledge Hub
          </Link>
          <span className="inline-block px-3 py-1 text-sm font-medium text-emerald-400 bg-emerald-500/10 rounded-full mb-6">
            FAQ
          </span>
          <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold text-foreground mb-6 leading-tight">
            Frequently Asked{' '}
            <span className="bg-gradient-to-r from-blue-400 to-blue-600 bg-clip-text text-transparent">
              Questions
            </span>
          </h1>
          <p className="text-xl sm:text-2xl text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            Find quick answers to common questions about Noor features, troubleshooting, and usage.
          </p>
          
          {/* Search & Filter */}
          <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
            <form className="flex gap-2 w-full sm:w-[400px]" role="search">
              <label htmlFor="faq-search" className="sr-only">Search FAQs</label>
              <div className="relative w-full">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <Input
                  id="faq-search"
                  name="search"
                  placeholder="Search FAQs..."
                  defaultValue={params.search}
                  className="pl-12 pr-4"
                />
              </div>
              <Button type="submit" className="whitespace-nowrap">
                Search
              </Button>
            </form>
            
            <div className="flex items-center gap-2">
              <Filter className="w-5 h-5 text-muted-foreground" />
              <select
                defaultValue={params.tag || 'all'}
                onChange={(e) => {
                  const url = new URL(window.location.href);
                  if (e.target.value === 'all') {
                    url.searchParams.delete('tag');
                  } else {
                    url.searchParams.set('tag', e.target.value);
                  }
                  url.searchParams.delete('page');
                  window.location.href = url.toString();
                }}
                className="bg-white/5 border border-white/10 rounded-lg px-4 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500/30 appearance-none bg-no-repeat bg-right pr-10"
                style={{
                  backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%236b7280' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E")`,
                  backgroundPosition: 'right 0.5rem center',
                  backgroundSize: '1rem',
                }}
              >
                <option value="all">All Topics</option>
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
              Frequently Asked Questions
            </h2>
            {params.tag && (
              <Badge variant="secondary" className="gap-1">
                <Tag className="w-3 h-3" />
                Filtered by: {params.tag}
                <Link 
                  href="/faq" 
                  className="ml-2 text-xs hover:underline"
                >
                  Clear
                </Link>
              </Badge>
            )}
          </div>
          
          {paginatedPosts.length === 0 ? (
            <div className="text-center py-20">
              <div className="w-16 h-16 rounded-full bg-blue-500/10 flex items-center justify-center mx-auto mb-6">
                <HelpCircle className="w-8 h-8 text-blue-400" />
              </div>
              <h2 className="text-2xl font-bold text-foreground mb-2">No FAQs found</h2>
              <p className="text-muted-foreground mb-6">
                {search ? `No FAQs matching "${search}"` : params.tag ? `No FAQs tagged "${params.tag}"` : 'No FAQs published yet'}
              </p>
              <Link href="/faq" className="inline-flex items-center gap-2 text-blue-400 hover:text-blue-300 transition-colors">
                <ArrowLeft className="w-4 h-4" />
                Clear filters
              </Link>
            </div>
          ) : (
            <>
              <Accordion type="single" collapsible className="w-full space-y-4">
                {paginatedPosts.map((post) => (
                  <AccordionItem key={post.id} value={post.slug}>
                    <AccordionTrigger className="text-left px-0 py-4 font-semibold text-lg text-foreground hover:text-blue-400 transition-colors flex items-center justify-between">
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
                            {post.publishedAt ? format(post.publishedAt, 'MMM d, yyyy') : ''}
                          </span>
                          <Separator orientation="vertical" className="h-3" />
                          <span className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            {post.readingTime} min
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
                    currentPage={page}
                    totalPages={totalPages}
                    baseUrl="/faq"
                    searchParams={{ tag: params.tag, search: params.search }}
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