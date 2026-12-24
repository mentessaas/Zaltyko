import { describe, expect, it } from "vitest";
import {
  loadBlogPostsSafe,
  loadComparisonsSafe,
  loadComparisonCrossLinks,
} from "@/lib/seo/related";

describe("related cross-links helpers", () => {
  describe("loadBlogPostsSafe", () => {
    it("devuelve [] para array vacio", async () => {
      expect(await loadBlogPostsSafe([])).toEqual([]);
    });

    it("carga un post existente", async () => {
      const [post] = await loadBlogPostsSafe([
        "migrar-excel-software-academia-gimnasia",
      ]);
      expect(post).not.toBeNull();
      expect(post!.title).toContain("Excel");
    });

    it("filtra slugs invalidos con fail-closed", async () => {
      const posts = await loadBlogPostsSafe([
        "migrar-excel-software-academia-gimnasia",
        "no-existe-este-slug",
        "organizar-cobros-mensuales-academia-gimnasia",
      ]);
      expect(posts.length).toBe(2);
      expect(posts[0].slug).toBe("migrar-excel-software-academia-gimnasia");
      expect(posts[1].slug).toBe("organizar-cobros-mensuales-academia-gimnasia");
    });

    it("devuelve [] cuando todos los slugs son invalidos", async () => {
      const posts = await loadBlogPostsSafe(["no-existe-1", "no-existe-2"]);
      expect(posts).toEqual([]);
    });
  });

  describe("loadComparisonsSafe", () => {
    it("carga comparativa existente", async () => {
      const [c] = await loadComparisonsSafe(["zaltyko-vs-excel"]);
      expect(c).not.toBeNull();
      expect(c!.competitor.name).toContain("Excel");
    });

    it("filtra slugs invalidos", async () => {
      const list = await loadComparisonsSafe([
        "zaltyko-vs-excel",
        "no-existe",
        "zaltyko-vs-glofox",
      ]);
      expect(list.length).toBe(2);
    });
  });

  describe("loadComparisonCrossLinks", () => {
    it("carga relatedPosts de la comparativa", async () => {
      const [c] = await loadComparisonsSafe(["zaltyko-vs-excel"]);
      const links = await loadComparisonCrossLinks(c!);
      // zaltyko-vs-excel tiene 3 relatedPosts en el JSON.
      expect(links.posts.length).toBeGreaterThanOrEqual(1);
    });

    it("comparativa sin relatedPosts devuelve vacios", async () => {
      const synthetic = {
        meta: { title: "", description: "", keywords: [] },
        hero: { badge: "", headline: "", subheadline: "" },
        competitor: { name: "", tagline: "" },
        table: [],
        zaltykoPros: [],
        zaltykoContras: [],
        competitorPros: [],
        competitorContras: [],
        idealForZaltyko: [],
        idealForCompetitor: [],
        faq: [],
        verdict: "",
      };
      const links = await loadComparisonCrossLinks(synthetic);
      expect(links.posts).toEqual([]);
      expect(links.comparisons).toEqual([]);
    });
  });
});
