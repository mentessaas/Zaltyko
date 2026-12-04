import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  user: { id: "c0000000-0000-4000-8000-000000000001" } as { id: string } | null,
  scope: vi.fn(),
  rateLimit: vi.fn(),
  getElement: vi.fn(),
  readFile: vi.fn(),
}));

vi.mock("node:fs/promises", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:fs/promises")>()),
  readFile: mocks.readFile,
}));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: async () => mocks.user }));
vi.mock("@/lib/rate-limit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/rate-limit")>()),
  rateLimit: mocks.rateLimit,
}));
vi.mock("@/modules/owner-dashboard/application/owner-scope", () => ({ resolveOwnerScope: mocks.scope }));
vi.mock("@/modules/element-library/application/element-library-service", () => ({
  getCatalogElement: mocks.getElement,
}));

const organizationId = "a0000000-0000-4000-8000-000000000001";
const locationId = "a0000000-0000-4000-8000-000000000002";
const elementId = "a0000000-0000-4000-8000-000000000003";
const FLAG = "ZALTYKO_ELEMENT_LIBRARY_3D_ENABLED";
const clip = JSON.stringify({
  formatVersion: 3,
  edition: "fig-wag-2025-2028",
  elementKey: "fx_salto_bwd_tuck_pike_or_stretched",
  apparatus: "floor",
  apparatusParams: { floorSize: 12 },
  fps: 30,
  duration: 1,
  bones: ["pelvis"],
  quatScale: 10000,
  posScale: 1000,
  root: [[0, 0, 0]],
  com: [[0, 900, 0]],
  quats: [[0, 0, 0, 10000]],
  phases: [{ t: 0, name: "Inicio", cue: "Mantén el cuerpo alineado." }],
  source: "fisica",
});

async function get(id = elementId) {
  const { GET } = await import("@/app/api/v1/owner/element-library/[elementId]/animation3d/route");
  const url = `https://zaltyko.test/api/v1/owner/element-library/${id}/animation3d?organizationId=${organizationId}&locationId=${locationId}`;
  return GET(new Request(url), { params: Promise.resolve({ elementId: id }) });
}

beforeEach(() => {
  vi.stubEnv(FLAG, "true");
  mocks.user = { id: "c0000000-0000-4000-8000-000000000001" };
  mocks.scope.mockReset().mockResolvedValue({ organization: { id: organizationId }, member: { id: "a0000000-0000-4000-8000-000000000005" } });
  mocks.rateLimit.mockReset().mockResolvedValue({ success: true, limit: 100, remaining: 99, reset: 0 });
  mocks.getElement.mockReset().mockResolvedValue({
    id: elementId,
    edition: { code: "fig-wag-2025-2028" },
    elementKey: "fx_salto_bwd_tuck_pike_or_stretched",
  });
  mocks.readFile.mockReset().mockResolvedValue(clip);
});

afterEach(() => vi.unstubAllEnvs());

describe("GET animación 3D del elemento", () => {
  it("con la bandera apagada responde no disponible y no busca la ficha", async () => {
    vi.stubEnv(FLAG, "false");
    const response = await get();
    expect(response.status).toBe(400);
    expect((await response.json()).type).toMatch(/element-animation-unavailable$/);
    expect(mocks.getElement).not.toHaveBeenCalled();
  });

  it("sin sesión responde 401", async () => {
    mocks.user = null;
    expect((await get()).status).toBe(401);
    expect(mocks.getElement).not.toHaveBeenCalled();
  });

  it("rechaza parámetros de ruta o consulta no válidos", async () => {
    const { GET } = await import("@/app/api/v1/owner/element-library/[elementId]/animation3d/route");
    const invalidId = await GET(new Request("https://zaltyko.test"), { params: Promise.resolve({ elementId: "bad-id" }) });
    expect(invalidId.status).toBe(400);
    const missingQuery = await GET(new Request(`https://zaltyko.test/api/${elementId}`), { params: Promise.resolve({ elementId }) });
    expect(missingQuery.status).toBe(400);
    expect(mocks.getElement).not.toHaveBeenCalled();
  });

  it("un archivo ausente responde 200 con data null", async () => {
    mocks.readFile.mockRejectedValueOnce(Object.assign(new Error("missing"), { code: "ENOENT" }));
    const response = await get();
    expect(response.status).toBe(200);
    expect((await response.json()).data).toBeNull();
  });

  it("un archivo malformado o que no coincide con la ficha responde no disponible", async () => {
    mocks.readFile.mockResolvedValueOnce("{");
    expect((await get()).status).toBe(400);

    mocks.getElement.mockResolvedValueOnce({
      id: elementId, edition: { code: "other-edition" }, elementKey: "fx_salto_bwd_tuck_pike_or_stretched",
    });
    mocks.readFile.mockResolvedValueOnce(clip);
    expect((await get()).status).toBe(400);

    mocks.getElement.mockResolvedValueOnce({
      id: elementId, edition: { code: "fig-wag-2025-2028" }, elementKey: "other_element",
    });
    mocks.readFile.mockResolvedValueOnce(clip);
    expect((await get()).status).toBe(400);
  });

  it("devuelve el clip validado con caché privada desactivada", async () => {
    const response = await get();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect((await response.json()).data).toMatchObject({
      formatVersion: 3,
      edition: "fig-wag-2025-2028",
      elementKey: "fx_salto_bwd_tuck_pike_or_stretched",
    });
  });
});
