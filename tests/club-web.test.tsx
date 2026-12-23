// @vitest-environment jsdom
import { readFileSync } from "node:fs";

import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Some pages choose their questions when they load.
vi.hoisted(() => {
  process.env.ZALTYKO_NEW_UI_ENABLED = "true";
});
vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ push: vi.fn() }) }));
vi.mock("next/font/local", () => ({ default: () => ({ variable: "font" }) }));

import FaqPage from "@/app/(site)/faq/page";
import SpainPage from "@/app/espana/page";
import HomePage, { metadata as homeMetadata } from "@/app/page";
import PricingPage from "@/app/pricing/page";
import { TryList } from "@/components/club/web/TryList";
import { NEW_UI_FLAG } from "@/lib/club-ui/flag";
import { helpArticles } from "@/lib/help/articles";
import { clubHelpCategories, clubHelpFaqs } from "@/lib/help/club-articles";
import { ESSENTIAL_FAQS } from "@/lib/launch/essential-public-catalog";
import { homeStructuredData } from "@/lib/launch/home-structured-data";
import { CLUB_FAQS, CLUB_SALE_NOTE, publicFaqs } from "@/lib/launch/public-faqs";

const user = userEvent.setup();
beforeEach(() => {
  vi.stubEnv(NEW_UI_FLAG, "true");
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
const answers = CLUB_FAQS.map(({ answer }) => answer).join(" ");
const guides = clubHelpCategories.flatMap(({ articles }) => articles);

describe("the public home, redesigned", () => {
  it("is only there with the switch on", () => {
    vi.stubEnv(NEW_UI_FLAG, "false");
    render(<HomePage />);
    expect(screen.queryByText("Pasa lista tocando a quien falta")).toBeNull();
    expect(publicFaqs()).toBe(ESSENTIAL_FAQS);
  });

  it("says what it is, and leads to an account, the demo and the prices", () => {
    render(<HomePage />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("El software de tu academia de gimnasia");
    const main = within(screen.getByRole("main"));
    expect(main.getAllByRole("link", { name: "Crear mi club gratis" })[0]!.getAttribute("href")).toMatch(/^\/auth\/register\?role=owner/);
    expect(main.getByRole("link", { name: "Probar la demo" }).getAttribute("href")).toBe("/demo?origen=inicio");
    expect(main.getByText(/^29\s€/)).toBeTruthy();
    expect(main.getByText(/^Sin tope de gimnastas.*290\s€ al año/)).toBeTruthy();
    expect(main.getByText("Hasta 30 gimnastas y dos personas en el equipo.")).toBeTruthy();
  });

  it("shows a still picture to who asks for less movement", () => {
    const { container } = render(<HomePage />);
    expect(container.querySelector("img")!.getAttribute("src")).toMatch(/-quieta\.webp$/);
    expect(screen.queryByRole("button", { name: "Parar los movimientos" })).toBeNull();
  });

  it("has one heading and every message in the page that search engines get", () => {
    const html = renderToStaticMarkup(<HomePage />);
    expect(html.match(/<h1[^>]*>([^<]*)<\/h1>/g)?.map((item) => item.replace(/<[^>]*>/g, ""))).toEqual(["El software de tu academia de gimnasia"]);
    for (const message of ["Pasa lista en tres toques", "Quién debe, cuánto y desde cuándo", "Tu Excel, convertido en club", "Sabes quién puede subir de nivel"]) {
      expect(html).toContain(`>${message}</p>`);
    }
    expect(String(homeMetadata.title ?? "")).not.toMatch(/tres toques/);
  });

  it("shows another element each time, with her own leotard, until somebody stops it", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
    const asked: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (asked.push(url), { ok: true, blob: async () => new Blob([url]) })));
    let made = 0;
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => `blob:${++made}`, revokeObjectURL: () => {} }));
    HTMLImageElement.prototype.decode = async () => {};
    const { container } = render(<HomePage />);
    const picture = () => container.querySelector("#main-content img")!.getAttribute("src");
    const wall = () => container.querySelector<HTMLElement>('[aria-labelledby="hero-title"]')!.style.getPropertyValue("--group-light");
    const walls: string[] = [];
    for (let turn = 1; turn <= 6; turn += 1) {
      await act(() => vi.advanceTimersByTimeAsync(turn === 1 ? 50 : 4000));
      expect(picture()).toBe(`blob:${turn}`);
      walls.push(wall());
    }
    expect(asked.map((url) => url.replace(/.*\/(\w+)-.*/, "$1"))).toEqual(["pirueta", "rueda", "mortal", "pirueta", "mortal"]);
    expect(new Set(walls.slice(0, 5)).size).toBe(5);
    expect(walls[5]).toBe(walls[0]);
    // The words go with her: one message at a time, and the heading of the page is always the same one.
    const shown = () => [...container.querySelectorAll('[aria-labelledby="hero-title"] .grid > div')].filter((item) => !item.className.includes("opacity-0"));
    expect(shown().map((item) => item.querySelector("h1, .font-club-display")!.textContent)).toEqual(["El software de tu academia de gimnasia"]);
    fireEvent.click(screen.getByRole("button", { name: "Parar los movimientos" }));
    await act(() => vi.advanceTimersByTimeAsync(20_000));
    expect(picture()).toBe("blob:6");
    fireEvent.click(screen.getByRole("button", { name: "Seguir con los movimientos" }));
    await act(() => vi.advanceTimersByTimeAsync(50));
    expect(picture()).toBe("blob:7");
    vi.useRealTimers();
  });

  it("shows the same questions and answers as its structured data", () => {
    const { container } = render(<HomePage />);
    const said = homeStructuredData({ description: "", url: "" }).faqPage.mainEntity;
    const seen = [...container.querySelectorAll("#main-content details")].map((item) => [item.querySelector("summary")!.textContent, item.querySelector("p")!.textContent]);
    expect(seen).toEqual(said.map(({ name, acceptedAnswer }) => [name, acceptedAnswer.text]));
  });
});

describe("the price of Club", () => {
  it("comes with whether it can be paid for yet, on every page that gives it", async () => {
    expect(CLUB_SALE_NOTE).toMatch(/todavía no está abierto/);
    for (const Page of [HomePage, PricingPage, SpainPage, FaqPage]) {
      const { container, unmount } = render(<Page />);
      expect(container.textContent).toMatch(/29\s€/);
      expect(container.textContent).toContain(CLUB_SALE_NOTE);
      unmount();
    }
  });

  it("does not list as included what is not on yet, and says a list comes in for free", () => {
    render(<PricingPage />);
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
