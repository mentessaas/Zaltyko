import { describe, expect, it, vi } from "vitest";
import { ESSENTIAL_PUBLIC_ROUTES, isOutsideEssentialLaunch, isRetiredLaunchMarketing } from "@/lib/launch/essential-routes";
import { BLOG_SLUGS } from "@/lib/seo/blog-slugs";
import { helpArticles } from "@/lib/help/articles";

import { loadBlogPost } from "@/lib/seo/blog";

vi.mock("@/lib/seo/site-url", () => ({ getPublicSiteUrl: () => "https://zaltyko.com" }));
import sitemap from "@/app/sitemap";

describe("essential launch sitemap", () => {
  it("emits the actual finite public route set, with no customer or historical marketing URLs", async () => {
    const entries = await sitemap();
    const paths = entries.map(entry => new URL(entry.url).pathname);
    expect(paths).toEqual([
      "/", "/conoce", "/features", "/pricing", "/gimnasia-artistica", "/gimnasia-ritmica", "/espana", "/mexico", "/pasar-de-excel",
      "/blog", "/recursos/categorias-2027", "/recursos/kit-academias",
      "/crea-tu-gimnasta", "/faq", "/contact", "/ayuda", "/terminos", "/politica-privacidad", "/contrato-datos",
      ...BLOG_SLUGS.map(slug => `/blog/${slug}`),
      ...helpArticles.map(article => `/help/${article.slug}`),
      "/llms.txt",
      "/llms-full.txt",
    ]);
    expect(paths.slice(0, ESSENTIAL_PUBLIC_ROUTES.length)).toEqual(ESSENTIAL_PUBLIC_ROUTES);
    expect(helpArticles.length).toBeGreaterThan(0);
    expect(new Set(paths).size).toBe(paths.length);
    for (const path of paths) {
      expect(isOutsideEssentialLaunch(path)).toBe(false);
      expect(isRetiredLaunchMarketing(path)).toBe(false);
      expect(path).not.toMatch(/^\/(?:api|app|dashboard|owner|super-admin|dev)(?:\/|$)/);
    }
  });

  it("uses the real content revision rather than the request time", async () => {
    const revisions = new Map(await Promise.all(BLOG_SLUGS.map(async slug => [slug as string, (await loadBlogPost("es", slug))!.dateModified] as const)));
    // The blog index, the calculator and the kit change with the newest guide.
    const newest = [...revisions.values()].sort().at(-1);
    for (const entry of await sitemap()) {
      const path = new URL(entry.url).pathname;
      const slug = path.match(/^\/blog\/(.+)$/)?.[1];
      const revision = slug ? revisions.get(slug) : /^\/(?:blog$|recursos\/)/.test(path) ? newest : "2026-10-26";
      expect(entry.lastModified, entry.url).toEqual(new Date(`${revision}T00:00:00Z`));
    }
  });
});
