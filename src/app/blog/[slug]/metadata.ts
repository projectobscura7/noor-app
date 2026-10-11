import { Metadata } from 'next';
import { getDb } from '@/lib/db';
import { unstable_cache } from 'next/cache';

async function getPublishedPosts() {
  const db = getDb();
  try {
    const posts = await db.blogPost.findMany({
      where: {
        status: 'PUBLISHED',
        publishedAt: { lte: new Date() },
      },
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
      },
    });
    return posts;
  } catch {
    return [];
  }
}

async function getPostBySlug(slug: string) {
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

const getCachedPosts = unstable_cache(getPublishedPosts, ['blog-posts'], { revalidate: 60 });
const getCachedPost = unstable_cache(getPostBySlug, ['blog-post'], { revalidate: 60 });

export async function generateStaticParams() {
  const posts = await getCachedPosts();
  return posts.map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = await getCachedPost(slug);
  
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
    },
    twitter: {
      card: 'summary_large_image',
      title: post.seoTitle || post.title,
      description: post.seoDesc || post.excerpt,
      images: post.coverImage ? [post.coverImage] : [],
    },
  };
}