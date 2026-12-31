// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ClubLibrary } from "@/components/club/library/ClubLibrary";
import { formatCatalogValue, formatFigReference } from "@/components/element-library/format";
import { elementAttributionText } from "@/modules/element-library/domain/element-library";
import type {
  CatalogElementCard,
  CatalogElementSummary,
  CatalogSearchResult,
  EditionView,
} from "@/modules/element-library/domain/library-requests";

const ORG = "00000000-0000-4000-8000-000000000001";
const SITE = "00000000-0000-4000-8000-000000000002";
const EDITION = "00000000-0000-4000-8000-000000000003";
const VAULT = "00000000-0000-4000-8000-000000000004";
const BEAM = "00000000-0000-4000-8000-000000000005";
const DOC = "https://www.gymnastics.sport/publicdir/rules/files/en_1.1%20-%20WAG%20COP%202025-2028.pdf";
const TITLE = "Código de Puntuación de Gimnasia Artística Femenina 2025-2028";

const edition: EditionView = {
  id: EDITION,
  code: "fig-wag-2025-2028",
  discipline: "artistic_female",
  title: TITLE,
  cycleStart: 2025,
  cycleEnd: 2028,
  coverDate: "2026-10-14",
  documentUrl: DOC,
  attribution: elementAttributionText({ title: TITLE, coverDate: "2026-10-14", documentUrl: DOC }),
};

const vault: CatalogElementSummary = {
  id: VAULT,
  elementKey: "vt_yurchenko_tuck",
  apparatus: "vault",
  group: "4",
  valueLetter: null,
  valuePoints: 4.2,
  figReference: "3.12",
  name: "Yurchenko con mortal atrás agrupado",
  shortName: "Yurchenko agrupado",
  hasNote: false,
};

const beam: CatalogElementSummary = {
  id: BEAM,
  elementKey: "bb_salto_back_layout",
  apparatus: "beam",
  group: "3",
  valueLetter: "D",
  valuePoints: null,
  figReference: null,
  name: "Mortal atrás en plancha",
  shortName: "Mortal atrás plancha",
  hasNote: false,
};

function card(summary: CatalogElementSummary, overrides: Partial<CatalogElementCard> = {}): CatalogElementCard {
  return {
    id: summary.id,
    elementKey: summary.elementKey,
    apparatus: summary.apparatus,
    group: summary.group,
    valueLetter: summary.valueLetter,
    valuePoints: summary.valuePoints,
    figReference: summary.figReference,
    name: summary.name,
    shortName: summary.shortName,
    discipline: "artistic_female",
    description: null,
    localVocabulary: null,
    edition,
    attribution: edition.attribution,
    note: null,
    readOnly: false,
    ...overrides,
  };
}

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

// jsdom has no dialogs of its own.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function routeFetch(options: { cards?: Record<string, CatalogElementCard>; search?: CatalogSearchResult } = {}) {
  fetchMock.mockImplementation(async (input, init) => {
    const url = new URL(String(input), "http://localhost");
    if (init?.method === "PUT") {
      const body = JSON.parse(String(init.body)) as { note: string | null; expectedRevision: number | null };
      return json(200, {
        data: {
          note: body.note
            ? { text: body.note, revision: (body.expectedRevision ?? 0) + 1, updatedAt: "2026-11-19T10:00:00.000Z" }
            : null,
          replayed: false,
        },
      });
    }
    if (url.pathname === "/api/v1/owner/element-library") {
      if (options.search) return json(200, { data: options.search });
      const apparatus = url.searchParams.get("apparatus");
      const elements = [vault, beam].filter((element) => !apparatus || element.apparatus === apparatus);
      return json(200, { data: { edition, elements, truncated: false } satisfies CatalogSearchResult });
    }
    const elementId = url.pathname.split("/").at(-1) ?? "";
    const found = options.cards?.[elementId];
    return found ? json(200, { data: found }) : json(404, { detail: "Elemento no encontrado" });
  });
}

function renderLibrary(disciplines: ("artistic_female" | "artistic_male" | "rhythmic")[] = ["artistic_female"], seasons: Array<{ name: string; href: string; discipline: string }> = []) {
  return render(<ClubLibrary organizationId={ORG} locationId={SITE} disciplines={disciplines} seasons={seasons} />);
}
const note = (text: string, revision: number) => ({ text, revision, updatedAt: "2026-11-19T10:00:00.000Z" });
async function openVault() {
  fireEvent.click(await screen.findByRole("button", { name: /Yurchenko agrupado/ }));
  return within(await screen.findByRole("dialog"));
}
const puts = () => fetchMock.mock.calls.filter(([, init]) => init?.method === "PUT").map(([, init]) => JSON.parse(String(init!.body)));

describe("formato de la biblioteca", () => {
  it("muestra la letra tal cual y los puntos con coma decimal", () => {
    expect(formatCatalogValue({ valueLetter: "D", valuePoints: null })).toBe("D");
    expect(formatCatalogValue({ valueLetter: null, valuePoints: 4.2 })).toBe("4,20 p.");
    expect(formatFigReference("3.12")).toBe("Nº 3.12");
  });
});

describe("the library of a club", () => {
  it("asks for the elements of one apparatus, from the site she looks at it", async () => {
    routeFetch();
    renderLibrary();
    expect(await screen.findByText("Yurchenko agrupado")).toBeTruthy();
    const first = new URL(String(fetchMock.mock.calls[0]![0]), "http://localhost").searchParams;
    expect(Object.fromEntries(first)).toMatchObject({ organizationId: ORG, locationId: SITE, discipline: "artistic_female", apparatus: "vault" });
    fireEvent.click(screen.getByRole("button", { name: "Barra de equilibrio" }));
    expect(await screen.findByText("Mortal atrás plancha")).toBeTruthy();
    expect(screen.queryByText("Yurchenko agrupado")).toBeNull();
  });

  it("keeps the official source on the sheet, and the words of the country", async () => {
    routeFetch({
      cards: {
        [VAULT]: card(vault, { localVocabulary: { countryCode: "MX", countryName: "México", terms: [{ key: "salto", es: "potro", local: ["caballo"], note: null }] } } as Partial<CatalogElementCard>),
      },
    });
    renderLibrary();
    const sheet = await openVault();
    expect((await sheet.findByRole("link", { name: /documento oficial/ })).getAttribute("href")).toBe(DOC);
    expect(sheet.getByText(/no está afiliado a la FIG/)).toBeTruthy();
    expect(sheet.getByText(/En México/)).toBeTruthy();
  });

  it("writes the note of the club with the version she saw, and marks it in the list", async () => {
    routeFetch({ cards: { [VAULT]: card(vault, { note: note("Primero la rondada", 3) }) } });
    renderLibrary();
    const sheet = await openVault();
    expect(await sheet.findByText("Primero la rondada")).toBeTruthy();
    fireEvent.click(sheet.getByRole("button", { name: "Cambiar la nota" }));
    fireEvent.change(sheet.getByLabelText("Escribe la nota"), { target: { value: "Primero la rondada, con colchoneta" } });
    fireEvent.click(sheet.getByRole("button", { name: "Guardar" }));
    expect(await sheet.findByText("Nota guardada.")).toBeTruthy();
    expect(puts()).toEqual([expect.objectContaining({ organizationId: ORG, locationId: SITE, expectedRevision: 3, note: "Primero la rondada, con colchoneta" })]);
    fireEvent.click(sheet.getByRole("button", { name: "Cerrar" }));
    expect(screen.getByText(/Con nota del club/)).toBeTruthy();
  });

  it("a first note has no version before it", async () => {
    routeFetch({ cards: { [VAULT]: card(vault) } });
    renderLibrary();
    const sheet = await openVault();
    fireEvent.click(await sheet.findByRole("button", { name: "Escribir una nota" }));
    fireEvent.change(sheet.getByLabelText("Escribe la nota"), { target: { value: "Con ayuda" } });
    fireEvent.click(sheet.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(puts()[0]).toMatchObject({ expectedRevision: null, note: "Con ayuda" }));
  });

  it("when somebody else changed it, keeps what she wrote and offers the last one", async () => {
    let reads = 0;
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      if (init?.method === "PUT") return json(409, { detail: "Otra persona ha cambiado la nota." });
      if (url.includes(VAULT)) return json(200, { data: card(vault, { note: ++reads === 1 ? note("Una", 1) : note("La de Marta", 2) }) });
      return json(200, { data: { edition, elements: [vault], truncated: false } });
    });
    renderLibrary();
    const sheet = await openVault();
    fireEvent.click(await sheet.findByRole("button", { name: "Cambiar la nota" }));
    fireEvent.change(sheet.getByLabelText("Escribe la nota"), { target: { value: "La mía" } });
    fireEvent.click(sheet.getByRole("button", { name: "Guardar" }));
    expect((await sheet.findByRole("alert")).textContent).toContain("Otra persona ha cambiado la nota.");
    expect((sheet.getByLabelText("Escribe la nota") as HTMLTextAreaElement).value).toBe("La mía");
    fireEvent.click(sheet.getByRole("button", { name: "Ver la última" }));
    expect(await sheet.findByText("La de Marta")).toBeTruthy();
  });

  it("in a read-only club the note is read and not written", async () => {
    routeFetch({ cards: { [VAULT]: card(vault, { note: note("Primero la rondada", 3), readOnly: true }) } });
    renderLibrary();
    const sheet = await openVault();
    expect(await sheet.findByText("Primero la rondada")).toBeTruthy();
    expect(sheet.queryByRole("button", { name: /nota/ })).toBeNull();
  });

  it("takes an element to the season of a group that trains the same", async () => {
    routeFetch({ cards: { [VAULT]: card(vault) } });
    renderLibrary(["artistic_female"], [
      { name: "Alevín", href: "/owner/attendance/temporada?groupId=g1", discipline: "artistic_female" },
      { name: "Conjunto", href: "/owner/attendance/temporada?groupId=g2", discipline: "rhythmic" },
    ]);
    const sheet = await openVault();
    expect((await sheet.findByRole("link", { name: "Alevín" })).getAttribute("href")).toBe("/owner/attendance/temporada?groupId=g1&elemento=vault%3A3.12");
    expect(sheet.queryByRole("link", { name: "Conjunto" })).toBeNull();
  });

  it("says that there are no reviewed elements yet, and asks for nothing without a discipline", async () => {
    routeFetch({ search: { edition: null, elements: [], truncated: false } });
    const { unmount } = renderLibrary();
    expect(await screen.findByText("Todavía no hay elementos revisados.")).toBeTruthy();
    unmount();
    fetchMock.mockClear();
    renderLibrary([]);
    expect(screen.getByRole("heading", { name: "Aquí estarán los elementos" })).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("when it is switched off says so and lets her try again", async () => {
    fetchMock.mockResolvedValue(json(503, { detail: "No disponible", errors: { reason: "element_library_unavailable" } }));
    renderLibrary();
    expect(await screen.findByRole("button", { name: "Volver a intentarlo" })).toBeTruthy();
  });
});
