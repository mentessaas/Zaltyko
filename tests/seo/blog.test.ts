import { describe, expect, it } from "vitest";

import { ESSENTIAL_PUBLIC_ROUTES } from "@/lib/launch/essential-routes";
import { getBlogSlugs, isBlogSlug, listBlogPosts, loadBlogPost } from "@/lib/seo/blog";
import { parseBlocks, parseInline } from "@/lib/seo/blog-blocks";
import { kitFile } from "@/lib/seo/club-kit";

const posts = await Promise.all(getBlogSlugs().map(async (slug) => (await loadBlogPost("es", slug))!));
const textOf = (post: (typeof posts)[number]) =>
  [post.title, post.description, post.excerpt, ...post.keywords, ...post.content].join("\n");

/** ADR-0029 §1.8: elements named after a gymnast never go in SEO, ads or campaigns. */
const EPONYMS =
  /\b(?:yurchenko|tsukahara|stalder|endo|jaeger|jager|tkatchev|gienger|korbut|biles|comaneci|thomas|magyar|diamidov|healy|moy|kovacs|kolman|shaposhnikova|popa|gogean|onodi|klimenko|sivado|kasamatsu|cuervo|roche|dragulescu|amanar|produnova|shushunova|chusovitina|hindorff|ricna|deltchev|khorkina|yang bo|auerbach|arabian)s?\b/i;

describe("blog", () => {
  it("every slug of the list has its article, and nothing else is a slug", async () => {
    expect(posts.map((post) => post?.slug)).toEqual(getBlogSlugs());
    expect((await listBlogPosts("es")).map(({ slug }) => slug)).toEqual(getBlogSlugs());
    expect(isBlogSlug("no-existe")).toBe(false);
    expect(await loadBlogPost("es", "no-existe")).toBeNull();
    expect(await loadBlogPost("en", getBlogSlugs()[0])).toBeNull();
  });

  it.each(posts)("$slug fits in a search result and has its dates", (post) => {
    expect(post.title.length).toBeLessThanOrEqual(65);
    expect(post.description.length).toBeGreaterThan(90);
    expect(post.description.length).toBeLessThanOrEqual(160);
    expect(post.keywords.length).toBeGreaterThan(0);
    for (const day of [post.datePublished, post.dateModified]) expect(day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(post.dateModified >= post.datePublished).toBe(true);
  });

  it.each(posts)("$slug only links to live pages, files that exist and HTTPS sources", (post) => {
    const live = new Set<string>([...ESSENTIAL_PUBLIC_ROUTES, ...getBlogSlugs().map((slug) => `/blog/${slug}`)]);
    const links = post.content.flatMap(parseInline).filter((part) => part.type === "link");
    for (const { href } of links) if (href.startsWith("/")) expect(live, href).toContain(href);
    // A link the parser does not accept would be shown as raw text.
    expect(post.content.flatMap(parseInline).filter((part) => part.type === "text" && /\]\(|\*\*/.test(part.text))).toEqual([]);
    for (const slug of post.relatedPosts) expect(slug === post.slug || !isBlogSlug(slug), slug).toBe(false);
    for (const file of post.downloads) expect(kitFile(file), file).toBeDefined();
    for (const { url } of post.sources) expect(url).toMatch(/^https:\/\/(?:rfegimnasia\.es|www\.boe\.es|www\.aepd\.es|www\.mjusticia\.gob\.es)\//);
  });

  it.each(posts)("$slug has whole tables under a heading", (post) => {
    let headings = 0;
    for (const block of parseBlocks(post.content)) {
      if (block.type === "h2") headings += 1;
      if (block.type !== "table") continue;
      expect(headings).toBeGreaterThan(0);
      expect(block.rows.length).toBeGreaterThan(1);
      for (const row of block.rows) expect(row, row.join("|")).toHaveLength(block.head.length);
    }
    expect(headings).toBeGreaterThan(2);
  });

  it.each(posts)("$slug names no gymnast, invents no reach and says where the rules come from", (post) => {
    const text = textOf(post);
    expect(text).not.toMatch(EPONYMS);
    expect(text).not.toMatch(/\d+ ?%? (?:de los |de nuestros )?(?:clubes|clubs|academias|clientes)\b|nuestros clientes|testimonio/i);
    expect(text).not.toMatch(/cumplimiento RGPD|100 ?% seguro/i);
    if (post.category !== "El día a día del club") expect(post.sources.length).toBeGreaterThan(0);
    if (/RFEG|federación/.test(post.content.join(" "))) expect(post.sources.some(({ url }) => url.includes("rfegimnasia.es"))).toBe(true);
  });
});

describe("article blocks", () => {
  it("joins consecutive items and rows, and keeps separate lists apart", () => {
    expect(parseBlocks(["Uno", "- a", "- b", "## T", "- c", "1. x", "2. y", "| H | I |", "| 1 | 2 |"])).toEqual([
      { type: "p", text: "Uno" },
      { type: "ul", items: ["a", "b"] },
      { type: "h2", text: "T" },
      { type: "ul", items: ["c"] },
      { type: "ol", items: ["x", "y"] },
      { type: "table", head: ["H", "I"], rows: [["1", "2"]] },
    ]);
  });

  it("reads bold and links, and leaves any other scheme as text", () => {
    expect(parseInline("a **b** [c](/blog) d")).toEqual([
      { type: "text", text: "a " },
      { type: "bold", text: "b" },
      { type: "text", text: " " },
      { type: "link", text: "c", href: "/blog" },
      { type: "text", text: " d" },
    ]);
    expect(parseInline("[x](javascript:alert)")).toEqual([{ type: "text", text: "[x](javascript:alert)" }]);
  });
});
