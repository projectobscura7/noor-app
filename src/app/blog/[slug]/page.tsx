import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { MDXRemote } from 'next-mdx-remote/rsc';
import { getDb } from '@/lib/db';
import { mdxComponents } from '@/components/blog/mdx-components';
import BlogPostClient from './BlogPostClient';

interface BlogPostPageProps {
  params: Promise<{ slug: string }>;
}

async function getPost(slug: string) {
  const db = getDb();
  try {
    const post = await db.blogPost.findUnique({
      where: { slug },
      include: {
        author: {
          select: { id: true, name: true, image: true },
        },
      },
    });
    return post;
  } catch {
    return null;
  }
}

export async function generateStaticParams() {
  const db = getDb();
  try {
    const posts = await db.blogPost.findMany({
      where: {
        status: 'PUBLISHED',
        publishedAt: { lte: new Date() },
      },
      select: { slug: true },
    });
    return posts.map((post) => ({ slug: post.slug }));
  } catch {
    return [];
  }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const db = getDb();
  try {
    const post = await db.blogPost.findUnique({
      where: { slug },
      select: {
        title: true,
        excerpt: true,
        seoTitle: true,
        seoDesc: true,
        coverImage: true,
        publishedAt: true,
        author: { select: { name: true } },
        tags: true,
      },
    });
    
    if (!post) {
      return { title: 'Post Not Found' };
    }
    
    return {
      title: post.seoTitle || `${post.title} — Noor Blog`,
      description: post.seoDesc || post.excerpt,
      openGraph: {
        title: post.seoTitle || post.title,
        description: post.seoDesc || post.excerpt,
        type: 'article',
        publishedTime: post.publishedAt?.toISOString(),
        authors: post.author?.name ? [post.author.name] : ['Noor Team'],
        images: post.coverImage ? [{ url: post.coverImage }] : [],
        tags: post.tags,
      },
      twitter: {
        card: 'summary_large_image',
        title: post.seoTitle || post.title,
        description: post.seoDesc || post.excerpt,
        images: post.coverImage ? [post.coverImage] : [],
      },
    };
  } catch {
    return { title: 'Post Not Found' };
  }
}

async function getPostData(slug: string) {
  const db = getDb();
  try {
    const post = await db.blogPost.findUnique({
      where: { slug },
      include: {
        author: {
          select: { id: true, name: true, image: true },
        },
      },
    });
    return post;
  } catch {
    return null;
  }
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await getPostData(slug);
  
  if (!post) notFound();
  
  const isPublished = post.status === 'PUBLISHED' && post.publishedAt && post.publishedAt <= new Date();
  
  if (!isPublished) notFound();
  
  const { content, ...postForClient } = post;

  return (
    <BlogPostClient post={postForClient} locale="en">
      <MDXRemote source={content} components={mdxComponents} />
    </BlogPostClient>
  );
}