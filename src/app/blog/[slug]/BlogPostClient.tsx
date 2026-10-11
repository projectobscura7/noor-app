'use client';

import { notFound } from 'next/navigation';
import { format } from 'date-fns';
import { ArrowLeft, Calendar, Clock, Tag, User, Share2, Bookmark, Heart } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { MDXRemote } from 'next-mdx-remote/rsc';
import { mdxComponents } from '@/components/blog/mdx-components';
import { Suspense } from 'react';

interface BlogPostClientProps {
  post: {
    id: string;
    slug: string;
    title: string;
    excerpt: string | null;
    content: string;
    coverImage: string | null;
    authorId: string;
    status: string;
    publishedAt: Date | null;
    tags: string[];
    readingTime: number;
    seoTitle: string | null;
    seoDesc: string | null;
    author: {
      id: string;
      name: string | null;
      image: string | null;
    } | null;
    createdAt: Date;
    updatedAt: Date;
  };
  locale: string;
}

export default function BlogPostClient({ post, locale }: BlogPostClientProps) {
  if (!post) notFound();
  
  const isPublished = post.status === 'PUBLISHED' && post.publishedAt && post.publishedAt <= new Date();
  
  if (!isPublished) notFound();
  
  return (
    <article className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
      <header className="mb-12">
        <Link 
          href={`/${locale}/blog`} 
          className="inline-flex items-center gap-2 text-sm text-emerald-400 hover:text-emerald-300 mb-8 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Blog
        </Link>
        
        <div className="flex items-center gap-2 text-sm text-muted-foreground mb-6">
          <span className="flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5" />
            {post.publishedAt ? format(post.publishedAt, 'MMMM d, yyyy') : 'Draft'}
          </span>
          <Separator orientation="vertical" className="h-4" />
          <span className="flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            {post.readingTime} min read
          </span>
        </div>
        
        <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold text-foreground mb-6 leading-tight">
          {post.title}
        </h1>
        
        {post.excerpt && (
          <p className="text-xl text-muted-foreground mb-8 leading-relaxed border-l-4 border-emerald-500 pl-4 italic">
            {post.excerpt}
          </p>
        )}
        
        <div className="flex items-center gap-4 mb-8">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-emerald-100 dark:bg-emerald-500/10 flex items-center justify-center text-emerald-700 dark:text-emerald-400 font-semibold">
              {post.author?.name?.charAt(0) || 'N'}
            </div>
            <div>
              <p className="font-medium text-foreground">{post.author?.name || 'Noor Team'}</p>
              <p className="text-sm text-muted-foreground">Author</p>
            </div>
          </div>
          
          <div className="flex items-center gap-2 ml-auto">
            <Button variant="ghost" size="icon" className="h-10 w-10">
              <Share2 className="w-5 h-5" />
            </Button>
            <Button variant="ghost" size="icon" className="h-10 w-10">
              <Bookmark className="w-5 h-5" />
            </Button>
            <Button variant="ghost" size="icon" className="h-10 w-10">
              <Heart className="w-5 h-5" />
            </Button>
          </div>
        </div>
        
        {post.tags && post.tags.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-8">
            {post.tags.map((tag) => (
              <Link
                key={tag}
                href={`/${locale}/blog?tag=${encodeURIComponent(tag)}`}
                className="px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-400 text-sm hover:bg-emerald-500/20 transition-colors"
              >
                <Tag className="w-3 h-3 mr-1" />
                {tag}
              </Link>
            ))}
          </div>
        )}
        
        {post.coverImage && (
          <div className="relative aspect-video rounded-2xl overflow-hidden mb-12">
            <img
              src={post.coverImage}
              alt={post.title}
              className="w-full h-full object-cover"
            />
          </div>
        )}
      </header>
      
      <div className="prose prose-invert prose-lg max-w-none dark:prose-invert">
        <Suspense fallback={<div className="space-y-6 animate-pulse">
          <div className="h-8 bg-white/5 rounded w-3/4" />
          <div className="h-4 bg-white/5 rounded w-full" />
          <div className="h-4 bg-white/5 rounded w-5/6" />
          <div className="h-4 bg-white/5 rounded w-full" />
        </div>}>
          <MDXRemote source={post.content} components={mdxComponents} />
        </Suspense>
      </div>
      
      <footer className="mt-16 pt-8 border-t border-border">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <Link href={`/${locale}/blog`} className="text-sm text-emerald-400 hover:text-emerald-300 transition-colors">
            ← All Articles
          </Link>
          <div className="flex items-center gap-4">
            <Link href={`/${locale}/blog?author=${post.authorId}`} className="text-sm text-muted-foreground hover:text-foreground transition-colors">
              More by {post.author?.name || 'Noor Team'}
            </Link>
          </div>
        </div>
        
        <Separator className="my-8" />
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Link 
            href={`/${locale}/blog`} 
            className="p-4 rounded-xl border border-border hover:border-emerald-500/30 hover:bg-emerald-500/5 transition-all"
          >
            <p className="text-sm text-muted-foreground mb-1">More Articles</p>
            <p className="font-medium text-foreground">Browse all blog posts</p>
          </Link>
          <Link 
            href={`/${locale}/guides`} 
            className="p-4 rounded-xl border border-border hover:border-emerald-500/30 hover:bg-emerald-500/5 transition-all"
          >
            <p className="text-sm text-muted-foreground mb-1">Guides & Tutorials</p>
            <p className="font-medium text-foreground">Learn with our guides</p>
          </Link>
        </div>
      </footer>
    </article>
  );
}