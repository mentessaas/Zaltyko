import type { Locale } from "@/i18n";
import { BLOG_SLUGS, type BlogSlug } from "./blog-slugs";

/** Groups of the blog index, in order. */
export const BLOG_CATEGORIES = ["Normativa 2027", "Menores y papeles", "El día a día del club"] as const;

export interface BlogSource {
  title: string;
  url: string;
}

export interface BlogPost {
  slug: BlogSlug;
  title: string;
  /** Meta description. */
  description: string;
  datePublished: string;
  /** Last time somebody read the sources again, shown on the page. */
  dateModified: string;
  author: string;
  excerpt: string;
  category: (typeof BLOG_CATEGORIES)[number];
  keywords: string[];
  relatedPosts: BlogSlug[];
  /** Official documents behind the facts. Empty when it is only our own method. */
  sources: BlogSource[];
  /** Files of the kit (public/recursos/kit-academias) that go with it. */
  downloads: string[];
  /** Small subset of Markdown: see blog-blocks.ts. */
  content: string[];
}

export type BlogSummary = Omit<BlogPost, "content" | "keywords" | "relatedPosts" | "sources" | "downloads">;

export function isBlogSlug(value: string): value is BlogSlug {
  return (BLOG_SLUGS as readonly string[]).includes(value);
}

export function getBlogSlugs(): BlogSlug[] {
  return [...BLOG_SLUGS];
}

export async function loadBlogPost(locale: Locale, slug: string): Promise<BlogPost | null> {
  if (locale !== "es") return null;
  if (!isBlogSlug(slug)) return null;
  try {
    const mod = await import(`@/content/blog/${locale}/${slug}.json`);
    return mod.default as BlogPost;
  } catch {
    return null;
  }
}

/** Every live article, in the order of BLOG_SLUGS. */
export async function listBlogPosts(locale: Locale): Promise<BlogSummary[]> {
  const posts = await Promise.all(BLOG_SLUGS.map((slug) => loadBlogPost(locale, slug)));
  return posts
    .filter((post): post is BlogPost => post !== null)
    .map(({ slug, title, description, datePublished, dateModified, author, excerpt, category }) => ({
      slug,
      title,
      description,
      datePublished,
      dateModified,
      author,
      excerpt,
      category,
    }));
}
