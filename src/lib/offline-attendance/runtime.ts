"use client";

/**
 * Pegamento del navegador: almacén único, usuario actual, envío por `fetch`,
 * descarga de la lista de hoy y limpieza al cerrar sesión. La lógica pura está
 * en queue.ts y snapshot.ts (con pruebas); aquí solo se conecta al navegador.
 */

import { createClient } from "@/lib/supabase/client";
import { isDemoAnswering } from "@/modules/demo/demo-guard";
import { OFFLINE_ATTENDANCE_EVENT } from "./events";
import { createIndexedDbStore, createMemoryStore, type OfflineStore } from "./store";
import { countPending, flushQueue, type Batch, type FlushSummary, type SendResult } from "./queue";
import { clearForSignOut, expireOfflineData, pendingBeforeSignOut } from "./lifecycle";
import { getFreshSnapshots, saveSnapshot, type TodayPayload } from "./snapshot";
import {
  isAttendanceStatus,
  type OfflineAttendanceSource,
  type SyncOutcome,
  type SyncResultEntry,
  type TodaySnapshot,
  snapshotKey,
} from "./types";

/** Evento del navegador: la cola o las listas han cambiado. */
export { OFFLINE_ATTENDANCE_EVENT };

export interface OfflineAttendanceChange {
  /** Resultado del último envío, si el cambio viene de enviar la cola. */
  flush?: FlushSummary;
  /** Club cuya lista se acaba de borrar: el servidor dice que ya no es de él. */
  forgottenClub?: string;
}

export const LAST_USER_KEY = "zaltyko:offline-attendance:user";

let storeSingleton: OfflineStore | null = null;

export function getOfflineStore(): OfflineStore {
  if (!storeSingleton) {
    storeSingleton =
      typeof indexedDB !== "undefined" ? createIndexedDbStore() : createMemoryStore();
  }
  return storeSingleton;
}

export function notifyOfflineAttendanceChanged(change: OfflineAttendanceChange = {}): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<OfflineAttendanceChange>(OFFLINE_ATTENDANCE_EVENT, { detail: change }));
}

function rememberUser(userId: string): void {
  try {
    localStorage.setItem(LAST_USER_KEY, userId);
  } catch {
    // Sin localStorage (modo privado): se vuelve a leer la sesión cada vez.
  }
}

function recallUser(): string | null {
  try {
    return localStorage.getItem(LAST_USER_KEY);
  } catch {
    return null;
  }
}

function forgetUser(): void {
  try {
    localStorage.removeItem(LAST_USER_KEY);
  } catch {
    // nada que borrar
  }
}

/** Usuaria de la sesión actual, solo si hay sesión (sin recurrir a la última conocida). */
export async function getSessionUserId(): Promise<string | null> {
  try {
    const { data } = await createClient().auth.getSession();
    const id = data.session?.user?.id ?? null;
    if (id) rememberUser(id);
    return id;
  } catch {
    return null;
  }
}

/**
 * Quién está usando el dispositivo. Con sesión se lee de ella; sin red y con
 * la sesión caducada se usa la última persona conocida.
 */
export async function resolveUserId(): Promise<string | null> {
  return (await getSessionUserId()) ?? recallUser();
}

/**
 * ¿Hay conexión de verdad y sesión iniciada? `true` / `false` si el servidor
 * contestó, `null` si no se pudo llegar (sin red o con cobertura inútil).
 * `navigator.onLine` solo dice que hay una red, no que Zaltyko responda.
 */
export async function probeAuthenticated(): Promise<boolean | null> {
  try {
    const response = await fetch("/api/auth/check", { cache: "no-store", headers: { Accept: "application/json" } });
    if (!response.ok) return null;
    const body: unknown = await response.json();
    const data = isPlainObject(body) && isPlainObject(body.data) ? body.data : null;
    return data && typeof data.authenticated === "boolean" ? data.authenticated : null;
  } catch {
    return null;
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const PROBLEM = "https://zaltyko.com/problems/";

/**
 * Cómo llama Zaltyko a su «no» (`not-found`, `forbidden`…). Sin valor si no lo
 * dice Zaltyko: la página de error de algo que esté en medio no cuenta.
 */
function problemCode(body: unknown): string | undefined {
  return isPlainObject(body) && typeof body.type === "string" && body.type.startsWith(PROBLEM)
    ? body.type.slice(PROBLEM.length)
    : undefined;
}

/**
 * Convierte la respuesta HTTP de `POST /api/attendance` (o, con
 * `idKey: "enrollmentId"`, la de `POST /api/v1/owner/attendance/sync`) en un
 * `SendResult`. En /owner cada resultado trae la inscripción, que en la cola
 * hace de «gimnasta».
 */
export function interpretSyncResponse(
  status: number,
  body: unknown,
  sentAthleteIds: string[],
  idKey: "athleteId" | "enrollmentId" = "athleteId"
): SendResult {
  if (status === 401) return { kind: "unauthorized" };
  if (status === 408 || status === 429 || status >= 500) return { kind: "retry" };
  if (status >= 400) {
    const code = isPlainObject(body) && typeof body.code === "string" ? body.code : problemCode(body);
    return { kind: "rejected", status, code };
  }

  // 2xx: se esperan resultados por gimnasta. Si el servidor no los manda
  // (versión antigua), todas se dan por aplicadas.
  const data = isPlainObject(body) && isPlainObject(body.data) ? body.data : null;
  const rawResults = data && Array.isArray(data.results) ? data.results : null;
  if (!rawResults) {
    return {
      kind: "ok",
      results: sentAthleteIds.map((athleteId) => ({ athleteId, outcome: "applied" as SyncOutcome })),
    };
  }
  const results: SyncResultEntry[] = [];
  for (const item of rawResults) {
    const id = isPlainObject(item) ? item[idKey] : undefined;
    if (
      isPlainObject(item) &&
      typeof id === "string" &&
      (item.outcome === "applied" || item.outcome === "duplicate" || item.outcome === "superseded")
    ) {
      results.push({
        athleteId: id,
        outcome: item.outcome,
        recordedAt: typeof item.recordedAt === "string" ? item.recordedAt : undefined,
      });
    }
  }
  return { kind: "ok", results };
}

/** Cuerpo de cada modelo de datos: el panel antiguo o /owner. */
function batchRequest(batch: Batch): { url: string; body: unknown; idKey: "athleteId" | "enrollmentId" } {
  // Hora de este móvil al enviar: el servidor compensa un reloj mal puesto.
  const sentAt = new Date().toISOString();
  if (batch.source === "owner") {
    return {
      url: "/api/v1/owner/attendance/sync",
      idKey: "enrollmentId",
      body: {
        organizationId: batch.academyId,
        sentAt,
        entries: batch.entries.map((e) => ({
          opId: e.opId,
          sessionId: batch.sessionId,
          enrollmentId: e.athleteId,
          status: e.status,
          markedAt: e.markedAt,
          seenRecordedAt: e.seenRecordedAt,
        })),
      },
    };
  }
  return {
    url: "/api/attendance",
    idKey: "athleteId",
    body: {
      sessionId: batch.sessionId,
      sentAt,
      entries: batch.entries.map((e) => ({
        athleteId: e.athleteId,
        status: e.status,
        markedAt: e.markedAt,
        opId: e.opId,
        seenRecordedAt: e.seenRecordedAt,
      })),
    },
  };
}

export async function sendBatch(batch: Batch): Promise<SendResult> {
  // Las marcas de verdad esperan a salir de la demo.
  if (isDemoAnswering()) return { kind: "retry" };
  try {
    const request = batchRequest(batch);
    const response = await fetch(request.url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request.body),
    });
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      // Un portal cautivo o un corte devuelven HTML: no es una respuesta de Zaltyko.
      if (response.ok) return { kind: "retry" };
    }
    return interpretSyncResponse(
      response.status,
      body,
      batch.entries.map((e) => e.athleteId),
      request.idKey
    );
  } catch {
    return { kind: "retry" };
  }
}

/** Envía la cola. De los clubes de los que ya no es, tampoco se queda la lista. */
export async function flushAttendance(store: OfflineStore, userId: string): Promise<FlushSummary> {
  const summary = await flushQueue(store, sendBatch, { userId });
  for (const academyId of summary.lostClubs) await forgetClubList(userId, academyId);
  return summary;
}

/** Envía las marcas pendientes. Devuelve `null` si no se sabe quién es la usuaria. */
export async function syncPendingAttendance(): Promise<FlushSummary | null> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return null;
  // Sin marcas pendientes no hay nada que enviar: ni se lee la sesión ni se
  // hace ninguna petición (esto corre en segundo plano en cada página).
  try {
    const queued = await getOfflineStore().listQueued();
    if (!queued.some((m) => m.state === "pending")) return null;
  } catch {
    return null;
  }
  const userId = await resolveUserId();
  if (!userId) return null;
  const summary = await flushAttendance(getOfflineStore(), userId);
  notifyOfflineAttendanceChanged({ flush: summary });
  return summary;
}

export async function pendingAttendanceCount(): Promise<number> {
  const userId = await resolveUserId();
  if (!userId) return 0;
  return countPending(getOfflineStore(), userId);
}

/** Listas borradas hasta ahora: lo que se pidió antes de la última no se guarda. */
let forgotten = 0;

/** Borra la lista (con nombres) de un club en este navegador, y solo la suya. */
async function forgetClubList(userId: string, academyId: string): Promise<void> {
  forgotten += 1;
  try {
    await getOfflineStore().deleteSnapshot(snapshotKey(userId, academyId));
    notifyOfflineAttendanceChanged({ forgottenClub: academyId });
  } catch {
    // Sin almacén no hay lista que borrar.
  }
}

/**
 * Pide la lista de hoy de una academia. Si el servidor contesta que no es suya
 * (403 o 404), borra la que hubiera guardada. Sin red, con un error pasajero o
 * con la sesión caducada no borra nada.
 */
async function readToday(academyId: string, source?: OfflineAttendanceSource): Promise<TodayPayload | null> {
  if ((typeof navigator !== "undefined" && navigator.onLine === false) || isDemoAnswering()) return null;
  try {
    const url =
      source === "owner"
        ? `/api/v1/owner/attendance/today?organizationId=${encodeURIComponent(academyId)}`
        : `/api/attendance/today?academyId=${encodeURIComponent(academyId)}`;
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    const body: unknown = await response.json();
    if ((response.status === 403 || response.status === 404) && problemCode(body)) {
      const userId = await resolveUserId();
      if (userId) await forgetClubList(userId, academyId);
    }
    if (!response.ok) return null;
    const payload = isPlainObject(body) && isPlainObject(body.data) ? (body.data as unknown as TodayPayload) : null;
    return payload && Array.isArray(payload.sessions) && typeof payload.userId === "string" ? payload : null;
  } catch {
    return null;
  }
}

/**
 * Descarga y guarda la lista de las sesiones de hoy de una academia
 * (`source: "owner"`: de una academia de /owner, que se identifica por su
 * `organizationId`).
 */
export async function refreshTodaySnapshot(
  academyId: string,
  source?: OfflineAttendanceSource
): Promise<TodaySnapshot | null> {
  const before = forgotten;
  const payload = await readToday(academyId, source);
  if (!payload || before !== forgotten) return null;
  try {
    // Se descartan sesiones o estados con forma inesperada antes de guardarlos.
    const safe: TodayPayload = {
      ...payload,
      // Lo que se guarda lo decide quien pide, no lo que diga la respuesta.
      academyId,
      ...(source ? { source } : {}),
      sessions: payload.sessions.map((session) => ({
        ...session,
        marks: Object.fromEntries(
          Object.entries(session.marks ?? {}).filter(([, mark]) => isAttendanceStatus(mark?.status))
        ),
      })),
    };

    const store = getOfflineStore();
    await expireOfflineData(store);
    rememberUser(safe.userId);
    const snapshot = await saveSnapshot(store, safe);
    notifyOfflineAttendanceChanged();
    return snapshot;
  } catch {
    return null;
  }
}

/**
 * Borra del dispositivo las listas (nombres de gimnastas). Con `keepQueue`
 * (por defecto) conserva las marcas sin enviar de cada usuaria, con caducidad:
 * una sesión caducada o un cierre desde otra pantalla no debe hacer perder lo
 * marcado en el tapiz. Si no queda nada guardado, olvida a la última usuaria.
 */
export async function clearOfflineAttendanceData(
  options: { keepQueue?: boolean; userId?: string | null } = {}
): Promise<void> {
  const keepQueue = options.keepQueue ?? true;
  try {
    const left = await clearForSignOut(getOfflineStore(), {
      userId: options.userId ?? recallUser(),
      keepQueue,
    });
    if (left === 0) forgetUser();
  } catch {
    // Si IndexedDB falla no hay nada más que borrar desde aquí.
  }
  notifyOfflineAttendanceChanged();
}

/**
 * Pregunta por cada lista guardada de quien ha entrado, esté en la página que
 * esté: a quien ya no es de un club, sus pantallas no se le abren y nadie más
 * lo preguntaría. Solo pregunta: no renueva lo guardado ni alarga su plazo.
 */
export async function checkKeptLists(): Promise<void> {
  const userId = await getSessionUserId();
  if (!userId) return;
  for (const { academyId, source } of await getFreshSnapshots(getOfflineStore(), userId)) {
    await readToday(academyId, source);
  }
}

/** Borra lo caducado (listas de más de 36 h, marcas de más de 7 días). */
export async function expireStoredAttendance(): Promise<void> {
  try {
    await expireOfflineData(getOfflineStore());
  } catch {
    // sin almacén no hay nada que caducar
  }
}

/**
 * Antes de cerrar sesión desde un botón: intenta enviar lo pendiente (hasta
 * 4 s). Si aún quedan marcas sin enviar, pregunta («Tienes N marcas sin
 * enviar»). Devuelve `false` si la persona prefiere no cerrar sesión todavía.
 * Si cierra, se borran las listas y se conservan esas marcas (con caducidad)
 * hasta que vuelva a entrar con la misma cuenta.
 */
export async function prepareOfflineSignOut(): Promise<boolean> {
  try {
    await Promise.race([
      syncPendingAttendance(),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000)),
    ]);
  } catch {
    // el cierre de sesión no debe bloquearse por esto
  }

  const userId = await resolveUserId();
  const pending = userId ? await pendingBeforeSignOut(getOfflineStore(), userId) : 0;
  if (pending > 0 && typeof window !== "undefined") {
    const proceed = window.confirm(
      `Tienes ${pending} marca${pending === 1 ? "" : "s"} sin enviar. ` +
        "Si cierras sesión ahora, se guardan en este móvil y se enviarán cuando vuelvas a entrar con esta cuenta " +
        "(durante 7 días). ¿Cerrar sesión?"
    );
    if (!proceed) return false;
  }
  await clearOfflineAttendanceData({ keepQueue: pending > 0, userId });
  return true;
}
