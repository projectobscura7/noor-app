import { Metadata } from 'next';
import Link from 'next/link';
import { format } from 'date-fns';
import { Calendar, Clock, Tag, ArrowRight, ArrowLeft, Search, Filter, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Pagination } from '@/components/ui/pagination';

interface BlogIndexPageProps {
  searchParams: Promise<{ page?: string; tag?: string; search?: string }>;
}

export async function getPublishedPosts(tag?: string, search?: string) {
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
  title: 'Blog — Noor',
  description: 'Latest articles, guides, and insights from the Noor team. Quran reading tips, prayer time guides, Islamic lifestyle, and app updates.',
};

export default async function BlogIndexPage({ searchParams }: { searchParams: Promise<{ page?: string; tag?: string; search?: string }> }) {
  const params = await searchParams;
  const page = parseInt(params.page || '1', 10);
  const tag = params.tag;
  const search = params.search;
  
  const [allPosts, allTags] = await Promise.all([
    getPublishedPosts(tag, search),
    getAllTags(),
  ]);
  
  const totalPages = Math.ceil(allPosts.length / POSTS_PER_PAGE);
  const paginatedPosts = allPosts.slice((page - 1) * POSTS_PER_PAGE, page * POSTS_PER_PAGE);
  
  return (
    <div className="min-h-screen bg-[#0C0A09]">
      <section className="relative py-20 sm:py-28 px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto text-center">
          <span className="inline-block px-3 py-1 text-sm font-medium text-emerald-400 bg-emerald-500/10 rounded-full mb-6">
            Noor Blog
          </span>
          <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold text-foreground mb-6 leading-tight">
            Latest Articles &{' '}
            <span className="bg-gradient-to-r from-emerald-400 to-[#D4A574] bg-clip-text text-transparent">
              Insights
            </span>
          </h1>
          <p className="text-xl sm:text-2xl text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            Quran reading tips, prayer time guides, Islamic lifestyle, and app updates from the Noor team.
          </p>
          
          <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
            <form className="flex gap-2 w-full sm:w-[400px]" role="search">
              <label htmlFor="blog-search" className="sr-only">Search articles</label>
              <div className="relative w-full">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <Input
                  id="blog-search"
                  name="search"
                  placeholder="Search articles..."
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
      
      <section className="py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-6xl mx-auto">
          {paginatedPosts.length === 0 ? (
            <div className="text-center py-20">
              <div className="w-16 h-16 rounded-full bg-emerald-500/10 flex items-center justify-center mx-auto mb-6">
                <Search className="w-8 h-8 text-emerald-400" />
              </div>
              <h2 className="text-2xl font-bold text-foreground mb-2">No articles found</h2>
              <p className="text-muted-foreground mb-6">
                {search ? `No articles matching "${search}"` : tag ? `No articles tagged "${tag}"` : 'No published articles yet'}
              </p>
              <Link href="/blog" className="inline-flex items-center gap-2 text-emerald-400 hover:text-emerald-300 transition-colors">
                <ArrowLeft className="w-4 h-4" />
                Clear filters
              </Link>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {paginatedPosts.map((post) => (
                  <Link key={post.id} href={`/blog/${post.slug}`} className="group">
                    <Card className="h-full overflow-hidden bg-white/5 border-white/10 hover:border-emerald-500/20 hover:bg-white/10 transition-all duration-300">
                      {post.coverImage && (
                        <div className="relative aspect-video overflow-hidden">
                          <img
                            src={post.coverImage}
                            alt={post.title}
                            className="w-full h-48 object-cover transition-transform duration-500 group-hover:scale-105"
                            loading="lazy"
                          />
                        </div>
                      )}
                      <CardContent className="p-5">
                        <div className="flex items-center gap-2 text-xs text-muted-foreground mb-3">
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5" />
                            {post.publishedAt ? format(post.publishedAt, 'MMM d, yyyy') : 'Draft'}
                          </span>
                          <Separator orientation="vertical" className="h-3" />
                          <span className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            {post.readingTime} min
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
                    currentPage={page}
                    totalPages={totalPages}
                    baseUrl="/blog"
                    searchParams={{ tag, search }}
                  />
                </div>
              )}
            </>
          )}
        </div>
      </section>
      
      <section className="py-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mx-auto text-center">
          <div className="rounded-3xl bg-gradient-to-br from-emerald-900/30 to-emerald-950/30 border border-emerald-500/20 p-10 sm:p-16">
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground mb-4">
              Stay Updated
            </h2>
            <p className="text-lg text-muted-foreground mb-8 max-w-xl mx-auto">
              Get the latest articles, guides, and app updates delivered to your inbox.
            </p>
            <form className="flex flex-col sm:flex-row items-center justify-center gap-4 max-w-md mx-auto">
              <Input
                type="email"
                placeholder="your@email.com"
                className="flex-1"
                required
              />
              <Button className="whitespace-nowrap">
                Subscribe
              </Button>
            </form>
            <p className="text-sm text-muted-foreground mt-4">
              No spam. Unsubscribe anytime.{' '}
              <Link href="/privacy" className="underline hover:text-emerald-400">Privacy Policy</Link>
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}