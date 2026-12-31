// @vitest-environment jsdom
import { existsSync, readFileSync } from "node:fs";

import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Some pages choose their questions when they load.
vi.hoisted(() => {
  process.env.ZALTYKO_NEW_UI_ENABLED = "true";
});
const places = vi.hoisted(() => ({ left: null as number | null }));
vi.mock("@/modules/saas-billing/application/first-clubs", () => ({ firstClubsPlacesLeft: async () => places.left }));
vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ push: vi.fn() }) }));
vi.mock("next/font/local", () => ({ default: () => ({ variable: "font" }) }));

import FaqPage from "@/app/(site)/faq/page";
import { ARTISTIC, EXCEL, MEXICO, RHYTHMIC, SPAIN } from "@/app/(site)/landings/landing-copy";
import SpainPage from "@/app/espana/page";
import ArtisticPage from "@/app/gimnasia-artistica/page";
import RhythmicPage from "@/app/gimnasia-ritmica/page";
import MexicoPage from "@/app/mexico/page";
import HomePage, { metadata as homeMetadata } from "@/app/page";
import ExcelPage from "@/app/pasar-de-excel/page";
import PricingPage from "@/app/pricing/page";
import { AfternoonClock } from "@/components/club/web/AfternoonClock";
import { DressGroup } from "@/components/club/web/DressGroup";
import { BODY_SAMPLE } from "@/components/club/web/story/LandingPieces";
import { HomePrices } from "@/components/club/web/HomePrices";
import { OPENING } from "@/components/club/web/story/gymnast-types";
import { TryFees } from "@/components/club/web/TryFees";
import { TryLevel } from "@/components/club/web/TryLevel";
import { TryList } from "@/components/club/web/TryList";
import { TryWeek } from "@/components/club/web/TryWeek";
import { hasElementSymbol } from "@/components/element-library/ElementSymbol";
import { BODY_GROUPS } from "@/components/element-library/format";
import { NEW_UI_FLAG } from "@/lib/club-ui/flag";
import { helpArticles } from "@/lib/help/articles";
import { clubHelpCategories, clubHelpFaqs } from "@/lib/help/club-articles";
import { ESSENTIAL_FAQS } from "@/lib/launch/essential-public-catalog";
import { homeStructuredData } from "@/lib/launch/home-structured-data";
import { CLUB_FAQS, CLUB_SALE_NOTE, publicFaqs } from "@/lib/launch/public-faqs";
import body from "@/modules/element-library/data/fig-rg-2025-2028/body.json";

const user = userEvent.setup();
/** Whether the visitor accepts movement. */
const moves = (yes: boolean) =>
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("no-preference") ? yes : !yes, addEventListener: () => {}, removeEventListener: () => {} }));
/** Everything is on the screen. */
class Seen {
  constructor(private tell: (entries: { isIntersecting: boolean }[]) => void) {}
  observe() {
    this.tell([{ isIntersecting: true }]);
  }
  disconnect() {}
}
const draw = vi.hoisted(() => vi.fn());
vi.mock("@/components/club/web/story/gymnast", () => ({ createGymnast: async () => ({ draw, dispose: () => {} }) }));
beforeEach(() => {
  vi.stubEnv(NEW_UI_FLAG, "true");
  moves(false);
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} });
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
const answers = CLUB_FAQS.map(({ answer }) => answer).join(" ");
const guides = clubHelpCategories.flatMap(({ articles }) => articles);

describe("the public home, redesigned", () => {
  it("is only there with the switch on", async () => {
    vi.stubEnv(NEW_UI_FLAG, "false");
    render(await HomePage());
    expect(screen.queryByText("Pasa lista tocando a quien falta")).toBeNull();
    expect(publicFaqs()).toBe(ESSENTIAL_FAQS);
  });

  it("says what it is, and leads to an account, the demo and the prices", async () => {
    render(await HomePage());
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("El software de tu academia de gimnasia");
    const main = within(screen.getByRole("main"));
    expect(main.getAllByRole("link", { name: "Crear mi club gratis" })[0]!.getAttribute("href")).toMatch(/^\/auth\/register\?role=owner/);
    expect(main.getByRole("link", { name: "Probar la demo" }).getAttribute("href")).toBe("/demo?origen=inicio");
    expect(main.getByText(/^29\s€/)).toBeTruthy();
    expect(main.getByText(/^Sin tope de gimnastas.*290\s€ al año/)).toBeTruthy();
    expect(main.getByText("Hasta 30 gimnastas y dos personas en el equipo.")).toBeTruthy();
  });

  it("tells the whole story, already finished, without movement or scripts", async () => {
    draw.mockClear();
    vi.stubGlobal("IntersectionObserver", Seen);
    const { container } = render(await HomePage());
    // She comes in several steps: long enough for all of them.
    await act(() => new Promise((ok) => setTimeout(ok, 50)));
    const story = container.querySelector(".club-story")!;
    expect([...story.querySelectorAll("img")].every((image) => /-quieta\.webp$/.test(image.getAttribute("src")!))).toBe(true);
    for (const done of ["Lista guardada", "Pagada", "Pasa al nivel 2"]) expect(story.textContent).toContain(done);
    expect(screen.queryByRole("button", { name: "Gírala" })).toBeNull();
    expect(draw).not.toHaveBeenCalled();
  });

  it("has one heading and every message in the page that search engines get", async () => {
    const html = renderToStaticMarkup(await HomePage());
    expect(html.match(/<h1[^>]*>([^<]*)<\/h1>/g)?.map((item) => item.replace(/<[^>]*>/g, ""))).toEqual(["El software de tu academia de gimnasia"]);
    for (const message of ["Pasa lista en tres toques", "Quién debe, cuánto y desde cuándo", "Tu Excel, convertido en club", "Sabes quién puede subir de nivel"]) {
      expect(html).toContain(`>${message}</h2>`);
    }
    expect(String(homeMetadata.title ?? "")).not.toMatch(/tres toques/);
  });

  it("goes from one scene to the next with the scroll, and back", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["setTimeout", "requestAnimationFrame", "cancelAnimationFrame", "performance"] });
    moves(true);
    draw.mockClear();
    // A stage of 1000 and a story of five scenes: 1000 of scroll each.
    let scrolled = 0;
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(5700);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      return (this.className.includes("club-story relative") ? { top: -scrolled, width: 1000, height: 5700 } : { top: 0, left: 0, width: 1000, height: 1000 }) as DOMRect;
    });
    const { container } = render(await HomePage());
    const to = async (where: number) => {
      scrolled = where;
      fireEvent.scroll(window);
      await act(() => vi.advanceTimersByTimeAsync(3000));
      return draw.mock.calls.at(-1)!;
    };
    const current = () => container.querySelector('.club-story [aria-current="step"]')!.textContent;
    const piece = (id: string) => container.querySelector(`[data-scene="${id}"] .club-story-piece`)!.textContent;

    const [first, at] = await to(0);
    expect(first).toMatchObject({ clip: "pirueta", base: "#6a3bd6" });
    expect(at).toBeCloseTo(OPENING.pirueta);
    expect(current()).toBe("Inicio");
    expect(piece("lista")).toContain("6 vienen");

    // The curtain is half way: the next one waits under it.
    const [, , , coming] = await to(850);
    expect(coming).toMatchObject({ turn: { clip: "rueda" }, at: 0 });

    const [second] = await to(1690);
    expect(second).toMatchObject({ clip: "rueda", base: "#c94600" });
    expect(current()).toBe("La lista");
    expect(piece("lista")).toContain("Lista guardada");
    await to(4700);
    expect(current()).toBe("Los niveles");
    await to(1100);
    expect(current()).toBe("La lista");
    expect(piece("lista")).toContain("6 vienen");
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("shows the same questions and answers as its structured data", async () => {
    const { container } = render(await HomePage());
    const said = homeStructuredData({ description: "", url: "" }).faqPage.mainEntity;
    const seen = [...container.querySelectorAll("#main-content details")].map((item) => [item.querySelector("summary")!.textContent, item.querySelector("p")!.textContent]);
    expect(seen).toEqual(said.map(({ name, acceptedAnswer }) => [name, acceptedAnswer.text]));
  });
});

describe("the pieces that can be tried", () => {
  it("dresses a group, and shows it with its name in the timetable", async () => {
    const { container } = render(<DressGroup />);
    await user.click(screen.getByRole("button", { name: "Frambuesa" }));
    await user.clear(screen.getByLabelText("Nombre del grupo"));
    await user.type(screen.getByLabelText("Nombre del grupo"), "Las Panteras");
    expect(container.querySelector("section")!.style.getPropertyValue("--group")).toBe("#d11a57");
    expect(screen.getByText("Las Panteras")).toBeTruthy();
  });

  it("puts the leotard on the gymnast, who does her element again", async () => {
    moves(true);
    vi.stubGlobal("IntersectionObserver", Seen);
    draw.mockClear();
    render(<DressGroup />);
    await waitFor(() => expect(draw).toHaveBeenCalled());
    await user.click(screen.getByRole("button", { name: "Frambuesa" }));
    await user.click(screen.getByRole("button", { name: "Mortal" }));
    await waitFor(() => expect(draw.mock.calls.at(-1)![0]).toMatchObject({ clip: "mortal", base: "#d11a57" }));
  });

  it("does not start her again when only the price changes", async () => {
    moves(true);
    vi.stubGlobal("IntersectionObserver", Seen);
    draw.mockClear();
    render(await PricingPage());
    await waitFor(() => expect(screen.getByRole("button", { name: "Ver el mortal" })).toBeTruthy());
    await act(() => new Promise((ok) => setTimeout(ok, 300)));
    const before = draw.mock.calls.length;
    await user.click(screen.getByRole("button", { name: "Al año" }));
    await act(() => new Promise((ok) => setTimeout(ok, 200)));
    expect(draw.mock.calls.length).toBe(before);
    await user.click(screen.getByRole("button", { name: "Ver el mortal" }));
    await act(() => new Promise((ok) => setTimeout(ok, 200)));
    expect(draw.mock.calls.length).toBeGreaterThan(before);
  });

  it("says who is training at the hour somebody chooses", () => {
    render(<AfternoonClock>Tarde</AfternoonClock>);
    const clock = screen.getByLabelText("Mueve la hora");
    fireEvent.change(clock, { target: { value: String(17 * 60 + 50) } });
    expect(screen.getByText("3 grupos en el tapiz")).toBeTruthy();
    fireEvent.change(clock, { target: { value: String(19 * 60 + 5) } });
    expect(screen.getByText("1 grupo en el tapiz")).toBeTruthy();
    expect(clock.getAttribute("aria-valuetext")).toBe("19:05");
  });

  it("points at the plan that fits, with the limit of the catalog", () => {
    render(<HomePrices saleNote={null} />);
    const yours = () => screen.getByText("Este es el tuyo").closest("article")!.querySelector("h3")!.textContent;
    const slider = screen.getByLabelText("¿Cuántas gimnastas hay en tu club?");
    fireEvent.change(slider, { target: { value: "30" } });
    expect(yours()).toBe("Gratis");
    fireEvent.change(slider, { target: { value: "31" } });
    expect(yours()).toBe("Club");
  });

  it("takes a payment off what is owed, and puts it back", async () => {
    render(<TryFees />);
    expect(screen.getByRole("status").textContent).toBe("Falta por pagar173 €");
    await user.click(screen.getByRole("button", { name: /^Ha pagado\s*, Pilar Vidal$/ }));
    expect(screen.getByRole("status").textContent).toBe("Falta por pagar83 €");
    await user.click(screen.getByRole("button", { name: /^Deshacer\s*, el pago de Pilar Vidal$/ }));
    expect(screen.getByRole("status").textContent).toBe("Falta por pagar173 €");
  });

  it("moves her up when she has every element", async () => {
    render(<TryLevel />);
    expect(screen.queryByText("Pasa al nivel 2")).toBeNull();
    for (const name of ["Puente desde el suelo", "Rondada"]) await user.click(screen.getByRole("button", { name }));
    expect(screen.getByText("Pasa al nivel 2")).toBeTruthy();
  });

  it("changes who gives a class for one day or for all of them", async () => {
    render(<TryWeek />);
    const given = () => screen.getAllByRole("button", { name: /^Base 3/ }).map((item) => item.textContent!.replace(/.*, /, ""));
    await user.click(screen.getByRole("button", { name: "Iván" }));
    expect(given()).toEqual(["Marta", "Iván", "Marta"]);
    await user.click(screen.getByRole("button", { name: "Siempre" }));
    await user.click(screen.getByRole("button", { name: "Nerea" }));
    expect(given()).toEqual(["Nerea", "Nerea", "Nerea"]);
  });
});

describe("the landing pages, as stories", () => {
  it("each have one heading, their own scenes and the full text for search engines", () => {
    for (const [Page, copy] of [[ArtisticPage, ARTISTIC], [RhythmicPage, RHYTHMIC], [SpainPage, SPAIN], [MexicoPage, MEXICO], [ExcelPage, EXCEL]] as const) {
      const html = renderToStaticMarkup(<Page />);
      expect(html.match(/<h1/g), copy.slug).toHaveLength(1);
      expect(html.match(/data-scene=/g)!.length, copy.slug).toBeGreaterThanOrEqual(3);
      expect(html, copy.slug).toContain(copy.lead);
      for (const picture of html.match(/\/gimnasta\/[\w-]+\.webp/g)!) expect(existsSync(`public${picture}`), picture).toBe(true);
    }
  });

  it("show rhythmic elements as they are in the library, and say how many there are", () => {
    const { elements } = body;
    for (const { key, shortName, family, value } of BODY_SAMPLE) {
      const real = elements.find(({ elementKey }) => elementKey === key)!;
      expect([shortName, family, value]).toEqual([real.shortName, BODY_GROUPS[real.group], real.valuePoints.toFixed(2).replace(".", ",")]);
      expect(hasElementSymbol(key)).toBe(true);
    }
    expect(renderToStaticMarkup(<RhythmicPage />)).toContain(`${elements.length} saltos, equilibrios y rotaciones`);
  });

  it("show only the element that rhythmic gymnasts do too", () => {
    const html = renderToStaticMarkup(<RhythmicPage />);
    expect(new Set(html.match(/\/gimnasta\/\w+/g))).toEqual(new Set(["/gimnasta/rueda"]));
  });
});

describe("the price of Club", () => {
  it("comes with whether it can be paid for yet, on every page that gives it", async () => {
    expect(CLUB_SALE_NOTE).toMatch(/todavía no está abierto/);
    for (const Page of [HomePage, PricingPage, SpainPage, FaqPage]) {
      const { container, unmount } = render(await Page());
      expect(container.textContent).toMatch(/29\s€/);
      expect(container.textContent).toContain(CLUB_SALE_NOTE);
      unmount();
    }
  });

  it("does not list as included what is not on yet, and says a list comes in for free", async () => {
    render(await PricingPage());
    const [free, club] = within(screen.getByRole("region", { name: "Planes" })).getAllByRole("listitem").filter((item) => item.querySelector("h2"));
    expect(free!.textContent).toContain("tu Excel");
    expect(club!.textContent).toMatch(/Más adelanteCobro automático de cuotas/);
  });

  it("is not promised to who cannot have it", () => {
    render(<SpainPage />);
    expect(screen.getByText(/Canarias, Ceuta o Melilla, de momento tienes Gratis/)).toBeTruthy();
    expect(document.body.textContent).not.toContain("sin letra pequeña");
  });
});

describe("the offer of the first clubs", () => {
  afterEach(() => {
    places.left = null;
  });

  it("says the places that are left, on the home and on the prices", async () => {
    places.left = 47;
    for (const Page of [HomePage, PricingPage]) {
      const { container, unmount } = render(await Page());
      expect(container.textContent).toContain("Los 50 primeros clubes tienen Club gratis 6 meses. Quedan 47 plazas.");
      expect(screen.getByRole("link", { name: "Cómo se consiguen" }).getAttribute("href")).toBe("/apuntate");
      expect(screen.queryByRole("link", { name: "Probar 30 días sin tarjeta" })).toBeNull();
      expect(container.textContent).toContain("Contratar Club todavía no está abierto.");
      unmount();
    }
  });

  it("is not on the page once there are none, or when it cannot be known", async () => {
    for (const left of [0, null]) {
      places.left = left;
      for (const Page of [HomePage, PricingPage]) {
        const { container, unmount } = render(await Page());
        expect(container.textContent).not.toContain("primeros clubes");
        expect(screen.getByRole("link", { name: "Probar 30 días sin tarjeta" })).toBeTruthy();
        unmount();
      }
    }
  });
});

describe("the list to try", () => {
  it("starts with everybody in, takes who is missing and says it back", async () => {
    render(<TryList />);
    expect(screen.getByRole("status").textContent).toBe("12 vienen. Toca a quien falte");
    await user.click(screen.getByRole("button", { name: /^Noa\s*Campos, ha venido$/ }));
    await user.click(screen.getByRole("button", { name: /^Irene\s*Pons, ha venido$/ }));
    expect(screen.getByRole("status").textContent).toBe("10 vienen y 2 faltan");
    await user.click(screen.getByRole("button", { name: /^Irene\s*Pons, falta$/ }));
    await user.click(screen.getByRole("button", { name: "Guardar lista" }));
    expect(document.activeElement?.textContent).toBe("Lista guardada. Han venido 11.");
    expect(screen.getByText("Ha faltado Noa.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Probar otra vez" }));
    expect(screen.getByRole("status").textContent).toBe("12 vienen. Toca a quien falte");
  });
});

describe("what the new pages promise", () => {
  it("keeps the questions and the limits of what can be said", () => {
    expect(CLUB_FAQS.map(({ question }) => question)).toEqual(ESSENTIAL_FAQS.map(({ question }) => question));
    for (const never of [/Network/, /multi-?sede/i, /99 €/, /vídeo|animaci/i]) expect(answers).not.toMatch(never);
    const about = (question: string) => CLUB_FAQS.find((faq) => faq.question === question)!.answer;
    expect(about("¿Puedo traer mis gimnastas desde un Excel?")).toContain("Las cuotas, los pagos y el historial no se importan");
    expect(about("¿Zaltyko cobra a las familias?")).toMatch(/^No\./);
    expect(about("¿Pueden entrar mis entrenadoras?")).toContain("No ve las cuotas");
  });

  it("does not name the screens of the previous panel", () => {
    const words = [answers, JSON.stringify(clubHelpFaqs), JSON.stringify(guides)].join(" ");
    expect(words).not.toMatch(/Resumen|Puesta en marcha|Hoy en el club|Alta de gimnasta|desde Equipo|Cuotas mensuales|Asistencia\b/);
  });

  it("has a guide at every address there was, naming only buttons that exist", () => {
    expect(guides.map(({ slug }) => slug)).toEqual(helpArticles.map(({ slug }) => slug));
    const files = import.meta.glob("../src/components/club/**/*.tsx", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
    const screens = Object.values(files).join("\n").replace(/\s+/g, " ") + readFileSync("src/lib/club-ui/sections.ts", "utf8");
    const named = [...JSON.stringify([guides, clubHelpFaqs]).matchAll(/«([^»]{2,})»/g)].map(([, name]) => name!);
    expect(named.length).toBeGreaterThan(12);
    expect([...new Set(named)].filter((name) => !screens.includes(name))).toEqual([]);
  });
});
