// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/blog" }));

import { CategoriesScreen } from "@/components/club/web/guides/CategoriesScreen";
import { ClubCalculator } from "@/components/club/web/guides/ClubCalculator";
import { GuideScreen } from "@/components/club/web/guides/GuideScreen";
import { GuidesScreen } from "@/components/club/web/guides/GuidesScreen";
import { GuideText, partId } from "@/components/club/web/guides/GuideText";
import { KitScreen } from "@/components/club/web/guides/KitScreen";
import { HelpGuideScreen } from "@/components/club/web/help/HelpGuideScreen";
import { HelpScreen } from "@/components/club/web/help/HelpScreen";
import { clubHelpCategories, clubHelpFaqs } from "@/lib/help/club-articles";
import { DISCIPLINES, yearsLabel } from "@/lib/rfeg/categories-2027";
import { BLOG_CATEGORIES, listBlogPosts, loadBlogPost } from "@/lib/seo/blog";
import { BLOG_SLUGS } from "@/lib/seo/blog-slugs";
import { KIT_FILES, kitFile } from "@/lib/seo/club-kit";

// Who asks for less movement sees her still: no 3D here.
beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const user = userEvent.setup();
const hrefs = (within_: HTMLElement = document.body) =>
  within(within_).getAllByRole("link").map((link) => link.getAttribute("href"));

describe("the guides, each topic on its cloth", () => {
  it("lists every guide once, under its topic", async () => {
    render(<GuidesScreen title="Guías" posts={await listBlogPosts("es")} />);
    for (const topic of ["Para usar ahora", ...BLOG_CATEGORIES]) screen.getByRole("region", { name: topic });
    const all = hrefs();
    for (const slug of BLOG_SLUGS) expect(all.filter((href) => href === `/blog/${slug}`), slug).toHaveLength(1);
    expect(all).toEqual(expect.arrayContaining(["/recursos/categorias-2027", "/recursos/kit-academias"]));
  });

  it.each(BLOG_SLUGS)("%s keeps its whole text, its parts and its sources", async (slug) => {
    const post = (await loadBlogPost("es", slug))!;
    render(
      <GuideScreen post={post} checkedOn="24 de diciembre de 2026" related={[]} downloads={post.downloads.map((file) => kitFile(file)!)} />
    );
    screen.getByRole("heading", { level: 1, name: post.title });
    const parts = post.content.filter((line) => line.startsWith("## ")).map((line) => line.slice(3));
    // Two parts with the same address would send to the first one.
    expect(new Set(parts.map(partId)).size).toBe(parts.length);
    const article = screen.getByRole("article");
    for (const part of parts) expect(within(article).getByRole("heading", { level: 2, name: part }).id).toBe(partId(part));
    for (const source of post.sources) expect(hrefs(article)).toContain(source.url);
    for (const file of post.downloads) expect(hrefs()).toContain(`/recursos/kit-academias/${file}`);
  });

  it("a table says its columns and its rows", () => {
    render(<GuideText content={["## Individual", "| Nacidas en | Aparato |", "| 2016 | Aro |"]} />);
    const table = within(screen.getByRole("region", { name: "Tabla: Individual" })).getByRole("table");
    within(table).getByRole("columnheader", { name: "Aparato" });
    within(table).getByRole("rowheader", { name: "2016" });
  });
});

describe("the calculator", () => {
  const answer = () => screen.getByTestId("answer").textContent;
  const born = (year: string) => user.selectOptions(screen.getByLabelText("Año de nacimiento"), year);

  it("answers for the leotard and the year chosen", async () => {
    render(<ClubCalculator />);
    await born("2016");
    expect(screen.getByRole("status").textContent).toBe("En 2027 cumple 11 años");
    expect(answer()).toContain("recomienda Base 6");
    expect(answer()).toContain("Alevín VO4");
    expect(answer()).not.toContain("Pre-Alevín VO3");
    await user.click(screen.getByRole("button", { name: "Rítmica femenina" }));
    expect(screen.getByRole("button", { name: "Rítmica femenina" }).getAttribute("aria-pressed")).toBe("true");
    expect(answer()).toContain("Alevín 2016Con aro");
    expect(answer()).toContain("InfantilCon 5 cuerdas");
    expect(answer()).not.toContain("recomienda");
  });

  it("goes year by year and stops at both ends", async () => {
    render(<ClubCalculator />);
    await user.click(screen.getByRole("button", { name: "Un año antes" }));
    expect((screen.getByLabelText("Año de nacimiento") as HTMLSelectElement).value).toBe("2016");
    await born("2003");
    await user.click(screen.getByRole("button", { name: "Un año antes" }));
    expect(screen.getByRole("status").textContent).toBe("En 2027 cumple 24 años o más");
    await user.click(screen.getByRole("button", { name: "Artística masculina" }));
    expect(answer()).toContain("No hay categoría para su año.");
    await born("2022");
    expect(screen.getByRole("button", { name: "Un año después" }).getAttribute("aria-disabled")).toBe("true");
    expect(answer()).toContain("Todavía no puede ir");
  });

  it("has every table of the regulations under it", () => {
    render(<CategoriesScreen sources={[DISCIPLINES[0].source]} checkedOn="24 de diciembre de 2026" yearsOf={yearsLabel} />);
    for (const { label, competitions } of DISCIPLINES)
      for (const { name } of competitions) screen.getByRole("region", { name: `${label}: ${name}`, hidden: true });
  });
});

describe("the templates and the help", () => {
  it("each template is downloaded with one tap and tells how it is used", () => {
    render(<KitScreen title="Plantillas gratis" />);
    for (const { file, label, format, guide } of KIT_FILES) {
      const link = screen.getByRole("link", { name: `Descargar en ${format}: ${label}` });
      expect(link.getAttribute("href")).toBe(`/recursos/kit-academias/${file}`);
      expect(link.hasAttribute("download")).toBe(true);
      expect(screen.getByRole("link", { name: `Cómo se usa: ${label}` }).getAttribute("href")).toBe(guide);
    }
  });

  it("the help reaches every guide, and a guide its sisters", () => {
    const articles = clubHelpCategories.flatMap((category) => category.articles);
    const { unmount } = render(<HelpScreen categories={clubHelpCategories} faqs={clubHelpFaqs} />);
    expect(hrefs()).toEqual(expect.arrayContaining(articles.map(({ slug }) => `/help/${slug}`)));
    for (const { question } of clubHelpFaqs) screen.getByText(question);
    unmount();
    const [article, ...siblings] = clubHelpCategories[1]!.articles;
    render(<HelpGuideScreen article={article!} part={1} siblings={siblings} />);
    const steps = within(screen.getByRole("region", { name: "Paso a paso" })).getAllByRole("listitem");
    expect(steps.map(({ textContent }) => textContent)).toEqual(article!.steps.map((step, i) => `Paso ${i + 1}${step}`));
    expect(hrefs()).toEqual(expect.arrayContaining(siblings.map(({ slug }) => `/help/${slug}`)));
  });
});
