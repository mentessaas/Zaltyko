export type OwnerStaffStatus = "active" | "archived" | "all";

export type OwnerStaffProfile = Readonly<{
  id: string;
  givenName: string;
  familyName: string;
  preferredName: string | null;
  isActive: boolean;
  version: string;
}>;

export type OwnerStaffPage = Readonly<{
  items: OwnerStaffProfile[];
  nextCursor: string | null;
}>;

export type OwnerStaffMutationReceipt = Readonly<{
  staffProfileId: string;
  version: string;
  isActive: boolean;
  replayed: boolean;
}>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const VERSION = /^v1_[a-f0-9]{64}$/u;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, expected: readonly string[]): boolean {
  const actual = Object.keys(value).sort();
  const sortedExpected = [...expected].sort();
  return actual.length === sortedExpected.length && actual.every((key, index) => key === sortedExpected[index]);
}

function isStaffProfile(value: unknown): value is OwnerStaffProfile {
  if (!isRecord(value) || !hasExactKeys(value, ["id", "givenName", "familyName", "preferredName", "isActive", "version"])) return false;
  return typeof value.id === "string" && UUID.test(value.id) &&
    typeof value.givenName === "string" && value.givenName.length > 0 &&
    typeof value.familyName === "string" && value.familyName.length > 0 &&
    (typeof value.preferredName === "string" || value.preferredName === null) &&
    typeof value.isActive === "boolean" &&
    typeof value.version === "string" && VERSION.test(value.version);
}

export function decodeOwnerStaffPage(payload: unknown): OwnerStaffPage | null {
  if (!isRecord(payload) || payload.ok !== true || !isRecord(payload.data)) return null;
  const data = payload.data;
  if (!hasExactKeys(data, ["items", "nextCursor"]) || !Array.isArray(data.items) || data.items.length > 50) return null;
  if (data.nextCursor !== null &&
      (typeof data.nextCursor !== "string" || data.nextCursor.length === 0 || data.nextCursor.length > 128)) return null;
  if (!data.items.every(isStaffProfile)) return null;
  const seen = new Set<string>();
  for (const item of data.items as OwnerStaffProfile[]) {
    const normalizedId = item.id.toLowerCase();
    if (seen.has(normalizedId)) return null;
    seen.add(normalizedId);
  }
  return { items: data.items as OwnerStaffProfile[], nextCursor: data.nextCursor };
}

export function decodeOwnerStaffMutationReceipt(
  status: number,
  payload: unknown,
): OwnerStaffMutationReceipt | null {
  if ((status !== 200 && status !== 201) || !isRecord(payload) || payload.ok !== true || !isRecord(payload.data)) return null;
  const data = payload.data;
  if (!hasExactKeys(data, ["receipt", "replayed"]) || typeof data.replayed !== "boolean" || !isRecord(data.receipt)) return null;
  const receipt = data.receipt;
  if (!hasExactKeys(receipt, ["staffProfileId", "version", "isActive"]) ||
      typeof receipt.staffProfileId !== "string" || !UUID.test(receipt.staffProfileId) ||
      typeof receipt.version !== "string" || !VERSION.test(receipt.version) ||
      typeof receipt.isActive !== "boolean") return null;
  return {
    staffProfileId: receipt.staffProfileId,
    version: receipt.version,
    isActive: receipt.isActive,
    replayed: data.replayed,
  };
}

export function ownerStaffErrorCode(payload: unknown): string | null {
  if (!isRecord(payload)) return null;
  if (typeof payload.code === "string") return payload.code;
  if (typeof payload.error === "string") return payload.error;
  return null;
}

export function ownerStaffErrorMessage(status: number, code: string | null): string {
  if (code === "IDEMPOTENCY_CONFLICT") return "Esto ya se había enviado antes. Mira cómo está su ficha antes de repetirlo.";
  if (code === "INVALID_RELATION") return "Esta persona también está como gimnasta o como familia. Su nombre se cambia en esa ficha.";
  if (status === 409) return "Alguien ha cambiado esta ficha mientras tanto. Cierra, mira cómo ha quedado y vuelve a cambiarla si hace falta.";
  if (status === 401) return "Tu sesión ha caducado. Vuelve a entrar.";
  if (status === 403) return "Tu cuenta no tiene permiso para cambiar el equipo.";
  if (status === 404) return "Esta ficha ya no está. Vuelve a abrir la página.";
  if (status === 400 || status === 415 || status === 422) return "Ese nombre no vale. Revísalo y vuelve a intentarlo.";
  if (status === 429) return "Has hecho muchos cambios seguidos. Espera un minuto y compruébalo.";
  return "No nos ha llegado la respuesta.";
}

export function isDefinitiveOwnerStaffRejection(status: number, code: string | null): boolean {
  return status >= 400 && status < 500 && status !== 408 && status !== 425 && status !== 429 && code !== "IDEMPOTENCY_CONFLICT";
}

export function normalizeOwnerStaffName(value: string): string {
  return value.normalize("NFC").trim().replace(/\s+/gu, " ");
}
