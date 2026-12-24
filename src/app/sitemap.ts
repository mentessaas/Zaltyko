import type { MetadataRoute } from "next";
import { ESSENTIAL_PUBLIC_ROUTES } from "@/lib/launch/essential-routes";
import { helpArticles } from "@/lib/help/articles";
import { listBlogPosts } from "@/lib/seo/blog";
import { getPublicSiteUrl } from "@/lib/seo/site-url";

// Discovery, marketplace and historical marketing are outside the first
// release. Do not query legacy or customer data to construct this sitemap.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getPublicSiteUrl();
  const lastModified = new Date("2026-10-26T00:00:00Z");
  const posts = await listBlogPosts("es");
  // The blog index, the calculator and the kit change with the guides.
  const guidesModified = new Date(`${posts.map(post => post.dateModified).sort().at(-1)}T00:00:00Z`);
  return [
    ...ESSENTIAL_PUBLIC_ROUTES.map(path => ({
      url: `${baseUrl}${path}`,
      lastModified: /^\/(?:blog|recursos\/)/.test(path) ? guidesModified : lastModified,
      changeFrequency: "weekly" as const,
      priority: path === "/" ? 1 : 0.8,
    })),
    // Each article carries the day its sources were last read.
    ...posts.map(post => ({
      url: `${baseUrl}/blog/${post.slug}`,
      lastModified: new Date(`${post.dateModified}T00:00:00Z`),
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    // Help guides linked from /ayuda, each with its own canonical: live,
    // launch-scoped content (SEO, 2026-11-12).
    ...helpArticles.map(article => ({
      url: `${baseUrl}/help/${article.slug}`,
      lastModified,
      changeFrequency: "monthly" as const,
      priority: 0.5,
    })),
    ...["/llms.txt", "/llms-full.txt"].map(path => ({
      url: `${baseUrl}${path}`,
      lastModified,
      changeFrequency: "monthly" as const,
      priority: 0.4,
    })),
  ];
}
