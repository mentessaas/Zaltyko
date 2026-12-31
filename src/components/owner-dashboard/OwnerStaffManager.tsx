"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";

import {
  decodeOwnerStaffMutationReceipt,
  decodeOwnerStaffPage,
  isDefinitiveOwnerStaffRejection,
  normalizeOwnerStaffName,
  ownerStaffErrorCode,
  ownerStaffErrorMessage,
  type OwnerStaffMutationReceipt,
  type OwnerStaffProfile,
  type OwnerStaffStatus,
} from "./owner-staff-contract";
import {
  clearOwnerStaffCommand,
  makeOwnerStaffCommand,
  markOwnerStaffCommandAttempted,
  ownerStaffCommandStorageKey,
  persistOwnerStaffCommand,
  readOwnerStaffCommand,
  sameOwnerStaffCommandRequest,
  withOwnerStaffCommandLock,
  type OwnerStaffCommand,
  type OwnerStaffOperation,
} from "./owner-staff-command-journal";
import { usePendingCommandExitWarning } from "./use-pending-command-exit-warning";
import { ClubDialog } from "@/components/club/ClubDialog";
import { ClubNotice } from "@/components/club/ClubNotice";
import { ClubButton } from "@/components/club/controls";
import { EmptyStage, StageHeader } from "@/components/club/EmptyStage";
import { TeamFace } from "@/components/club/gymnast/TeamFace";
import { fieldClass } from "@/components/club/schedule/fields";

const STAFF_ENDPOINT = "/api/v1/owner/staff";
const PAGE_SIZE = 25;
const CANNOT_KEEP = "Este navegador no nos deja guardar los cambios con seguridad. No se ha enviado nada: prueba con otro navegador.";
const OLD_BROWSER = "Este navegador es antiguo y aquí no puede guardar cambios. No se ha enviado nada: actualízalo y vuelve a abrir esta página.";
const OTHER_TAB = "Tienes el equipo abierto en otra pestaña y está guardando algo. No se ha enviado nada: espera un momento y vuelve a intentarlo.";
const NOT_SENT = "No se ha podido enviar. No ha cambiado nada: vuelve a intentarlo.";
const NOT_READ = "Ahora mismo no podemos enseñarte el equipo. Comprueba la conexión y vuelve a intentarlo.";

type NameDraft = { givenName: string; familyName: string; preferredName: string };
const EMPTY_DRAFT: NameDraft = { givenName: "", familyName: "", preferredName: "" };

function availableStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function displayName(profile: OwnerStaffProfile): string {
  return `${profile.givenName} ${profile.familyName}`;
}

function normalizeDraft(draft: NameDraft) {
  return {
    givenName: normalizeOwnerStaffName(draft.givenName),
    familyName: normalizeOwnerStaffName(draft.familyName),
    preferredName: normalizeOwnerStaffName(draft.preferredName) || null,
  };
}

function NameFields({
  draft,
  disabled,
  onChange,
}: {
  draft: NameDraft;
  disabled: boolean;
  onChange: (field: keyof NameDraft, value: string) => void;
}) {
  const field = (name: keyof NameDraft, required: boolean, first = false) => (
    <input
      name={name}
      autoFocus={first}
      autoComplete="off"
      required={required}
      maxLength={100}
      value={draft[name]}
      onChange={(event) => onChange(name, event.target.value)}
      disabled={disabled}
      className={fieldClass}
    />
  );
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1.5 font-semibold">
          Nombre
          {field("givenName", true, true)}
        </label>
        <label className="grid gap-1.5 font-semibold">
          Apellidos
          {field("familyName", true)}
        </label>
      </div>
      <label className="grid gap-1.5 font-semibold">
        Cómo se le llama en el club, si es de otra forma
        {field("preferredName", false)}
      </label>
    </>
  );
}

function newIdempotencyKey(): string | null {
  try {
    return window.crypto.randomUUID();
  } catch {
    return null;
  }
}

function receiptMatchesCommand(command: OwnerStaffCommand, receipt: OwnerStaffMutationReceipt): boolean {
  if (command.operation === "create") return receipt.isActive;
  if (command.staffProfileId?.toLowerCase() !== receipt.staffProfileId.toLowerCase()) return false;
  if (command.operation === "archive") return !receipt.isActive;
  if (command.operation === "reactivate") return receipt.isActive;
  return true;
}

/** Whose record it is: written in the request, or in the list when it only carries the identifier. */
function commandName(command: OwnerStaffCommand, items: readonly OwnerStaffProfile[]): string {
  const { givenName, familyName } = JSON.parse(command.body) as { givenName?: string; familyName?: string };
  if (givenName && familyName) return `${givenName} ${familyName}`;
  const profile = items.find(({ id }) => id === command.staffProfileId);
  return profile ? displayName(profile) : "esta persona";
}

const HALF_DONE: Record<OwnerStaffOperation, (name: string) => string> = {
  create: (name) => `añadir a ${name}`,
  update: (name) => `cambiar el nombre a ${name}`,
  archive: (name) => `quitar del equipo a ${name}`,
  reactivate: (name) => `devolver al equipo a ${name}`,
};

/** What was saved. When the answer had been lost, the list below may already have moved on: it says no more than that. */
function savedText({ operation }: OwnerStaffCommand, name: string, replayed: boolean): string {
  if (replayed) return "Sí se había guardado. Aquí tienes el equipo como está ahora.";
  if (operation === "create") return `${name} ya está en el equipo.`;
  if (operation === "update") return `Guardado: ${name}.`;
  if (operation === "archive") return `${name} ya no sale en el equipo. Su ficha se queda en «Ver quién ya no está».`;
  return `${name} vuelve a estar en el equipo.`;
}

function headingOf(count: number, more: boolean, archived: boolean): string {
  const many = more ? `Más de ${count}` : String(count);
  if (archived) return count === 1 ? "Una persona ya no está en el equipo" : `${many} personas ya no están en el equipo`;
  return count === 1 ? "Una persona del equipo no tiene cuenta" : `${many} personas del equipo no tienen cuenta`;
}

/**
 * The people of the team without an account of their own: their names, and who is no longer there. Who does sign in, the
 * invitations and the access are in Club.
 */
export function OwnerStaffManager({
  organizationId,
  clubHref = null,
}: {
  organizationId: string;
  /** Where somebody is invited. Null when that screen is off. */
  clubHref?: string | null;
}) {
  const [status, setStatus] = useState<OwnerStaffStatus>("active");
  const [items, setItems] = useState<OwnerStaffProfile[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [listState, setListState] = useState<"loading" | "ready" | "error">("loading");
  const [listError, setListError] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [journalState, setJournalState] = useState<"checking" | "ready" | "blocked">("checking");
  const [pendingCommand, setPendingCommand] = useState<OwnerStaffCommand | null>(null);
  const [busy, setBusy] = useState(false);
  /** Asking again for something half done. The first time, the dialog stays open while it saves. */
  const [checking, setChecking] = useState(false);
  const [mutationError, setMutationError] = useState("");
  const [notice, setNotice] = useState("");
  const [adding, setAdding] = useState(false);
  const [createDraft, setCreateDraft] = useState<NameDraft>(EMPTY_DRAFT);
  const [editDraft, setEditDraft] = useState<(NameDraft & { staffProfileId: string; version: string }) | null>(null);
  const commandFlowRef = useRef(false);
  const mountedRef = useRef(true);
  const pendingRef = useRef<OwnerStaffCommand | null>(null);
  const itemsRef = useRef(items);
  const organizationRef = useRef(organizationId);
  const listRequestRef = useRef(0);
  const shownRef = useRef<OwnerStaffStatus | null>(null);
  pendingRef.current = pendingCommand;
  itemsRef.current = items;
  organizationRef.current = organizationId;
  usePendingCommandExitWarning(pendingCommand !== null, pendingRef);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  useEffect(() => {
    setJournalState("checking");
    setPendingCommand(null);
    setMutationError("");
    const storage = availableStorage();
    if (!storage) {
      setJournalState("blocked");
      setMutationError(CANNOT_KEEP);
      return;
    }
    const current = readOwnerStaffCommand(storage, organizationId);
    if (current.kind === "pending") {
      setPendingCommand(current.command);
      setJournalState("ready");
      setMutationError("");
    } else if (current.kind === "invalid" || current.kind === "unavailable") {
      setJournalState("blocked");
      setMutationError(CANNOT_KEEP);
    } else {
      setJournalState("ready");
    }
  }, [organizationId]);

  useEffect(() => {
    const storageKey = ownerStaffCommandStorageKey(organizationId);
    function reconcileOtherTab(event: StorageEvent) {
      if (event.key !== storageKey) return;
      const storage = availableStorage();
      if (!storage) {
        setJournalState("blocked");
        setMutationError(CANNOT_KEEP);
        return;
      }
      const current = readOwnerStaffCommand(storage, organizationId);
      if (current.kind === "pending") {
        setPendingCommand(current.command);
        setJournalState("ready");
        setMutationError("");
      } else if (current.kind === "none" && pendingRef.current) {
        setPendingCommand(null);
        setJournalState("ready");
        setMutationError("");
        setRefreshKey((value) => value + 1);
      } else if (current.kind === "invalid" || current.kind === "unavailable") {
        setJournalState("blocked");
        setMutationError(CANNOT_KEEP);
      }
    }
    window.addEventListener("storage", reconcileOtherTab);
    return () => window.removeEventListener("storage", reconcileOtherTab);
  }, [organizationId]);

  useEffect(() => {
    const controller = new AbortController();
    const requestId = ++listRequestRef.current;
    setListError("");
    // Read again after a change, the names stay on screen until the new ones come.
    const again = shownRef.current === status;
    shownRef.current = status;
    setListState((current) => (again && current === "ready" ? current : "loading"));
    if (!again) {
      setItems([]);
      setNextCursor(null);
    }
    setLoadingMore(false);
    const query = new URLSearchParams({ organizationId, status, limit: String(PAGE_SIZE) });
    void fetch(`${STAFF_ENDPOINT}?${query.toString()}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => ({ response, payload: await response.json().catch(() => null) }))
      .then(({ response, payload }) => {
        if (controller.signal.aborted || requestId !== listRequestRef.current) return;
        const page = response.status === 200 ? decodeOwnerStaffPage(payload) : null;
        if (!page) {
          setListError(response.status === 200
            ? NOT_READ
            : ownerStaffErrorMessage(response.status, ownerStaffErrorCode(payload)));
          setListState("error");
          return;
        }
        setItems(page.items);
        setNextCursor(page.nextCursor);
        setListState("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted && requestId === listRequestRef.current) {
          setListError(NOT_READ);
          setListState("error");
        }
      });
    return () => controller.abort();
  }, [organizationId, status, refreshKey]);

  const canWrite = journalState === "ready" && pendingCommand === null && !busy;

  async function loadMore() {
    if (!nextCursor || loadingMore || listState !== "ready") return;
    const requestId = listRequestRef.current;
    const cursor = nextCursor;
    setLoadingMore(true);
    setListError("");
    const query = new URLSearchParams({ organizationId, status, limit: String(PAGE_SIZE), cursor });
    try {
      const response = await fetch(`${STAFF_ENDPOINT}?${query.toString()}`, { cache: "no-store" });
      const payload: unknown = await response.json().catch(() => null);
      if (requestId !== listRequestRef.current) return;
      const page = response.status === 200 ? decodeOwnerStaffPage(payload) : null;
      if (!page) {
        setListError(response.status === 200
          ? NOT_READ
          : ownerStaffErrorMessage(response.status, ownerStaffErrorCode(payload)));
        return;
      }
      setItems((current) => {
        const seen = new Set(current.map((item) => item.id.toLowerCase()));
        return [...current, ...page.items.filter((item) => !seen.has(item.id.toLowerCase()))];
      });
      setNextCursor(page.nextCursor);
    } catch {
      if (requestId === listRequestRef.current) setListError(NOT_READ);
    } finally {
      if (requestId === listRequestRef.current) setLoadingMore(false);
    }
  }

  async function executeCommandUnderLock(command: OwnerStaffCommand, storage: Storage) {
    if (command.organizationId !== organizationRef.current) return;
    const stored = readOwnerStaffCommand(storage, organizationId);
    if (stored.kind !== "pending" || JSON.stringify(stored.command) !== JSON.stringify(command)) {
      setJournalState(stored.kind === "none" ? "blocked" : "ready");
      if (stored.kind === "pending") setPendingCommand(stored.command);
      setMutationError(NOT_SENT);
      return;
    }

    const hadUncertainPriorAttempt = stored.command.attempted;
    const attemptedCommand = markOwnerStaffCommandAttempted(storage, command);
    if (!attemptedCommand) {
      setPendingCommand(command);
      setJournalState("ready");
      setMutationError(NOT_SENT);
      return;
    }
    setPendingCommand(attemptedCommand);
    setMutationError("");
    setNotice("");

    try {
      const response = await fetch(attemptedCommand.endpoint, {
        method: attemptedCommand.method,
        headers: { "content-type": "application/json", "Idempotency-Key": attemptedCommand.idempotencyKey },
        body: attemptedCommand.body,
        cache: "no-store",
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!mountedRef.current || attemptedCommand.organizationId !== organizationRef.current) return;

      const decodedReceipt = decodeOwnerStaffMutationReceipt(response.status, payload);
      if (decodedReceipt && receiptMatchesCommand(attemptedCommand, decodedReceipt)) {
        const cleared = clearOwnerStaffCommand(storage, attemptedCommand);
        if (cleared) {
          setPendingCommand(null);
          setJournalState("ready");
          setMutationError("");
          if (attemptedCommand.operation === "create") {
            setCreateDraft(EMPTY_DRAFT);
            setAdding(false);
          }
          if (attemptedCommand.operation === "update") setEditDraft(null);
          setNotice(savedText(attemptedCommand, commandName(attemptedCommand, itemsRef.current), decodedReceipt.replayed));
        } else {
          setPendingCommand(attemptedCommand);
          setJournalState("ready");
          setMutationError("Está guardado, pero este navegador no lo ha apuntado. Compruébalo otra vez: no se hará dos veces.");
        }
        setRefreshKey((value) => value + 1);
        return;
      }

      const code = ownerStaffErrorCode(payload);
      const message = ownerStaffErrorMessage(response.status, code);
      if (!hadUncertainPriorAttempt && isDefinitiveOwnerStaffRejection(response.status, code)) {
        const cleared = clearOwnerStaffCommand(storage, attemptedCommand);
        if (cleared) {
          setPendingCommand(null);
          setJournalState("ready");
          setMutationError(message);
        } else {
          setPendingCommand(attemptedCommand);
          setJournalState("ready");
          setMutationError(message);
        }
      } else {
        setPendingCommand(attemptedCommand);
        setJournalState("ready");
        setMutationError(message);
      }
      setRefreshKey((value) => value + 1);
    } catch {
      if (mountedRef.current && attemptedCommand.organizationId === organizationRef.current) {
        setPendingCommand(attemptedCommand);
        setJournalState("ready");
        setMutationError("Se ha cortado la conexión.");
        setRefreshKey((value) => value + 1);
      }
    }
  }

  function commandFor(operation: OwnerStaffOperation, idempotencyKey: string, profile?: OwnerStaffProfile): OwnerStaffCommand | null {
    try {
      if (operation === "create") {
        const fields = normalizeDraft(createDraft);
        if (!fields.givenName || !fields.familyName) {
          setMutationError("Escribe el nombre y los apellidos.");
          return null;
        }
        return makeOwnerStaffCommand({ operation, organizationId, ...fields }, idempotencyKey);
      }
      if (!profile) return null;
      if (operation === "update") {
        if (!editDraft || editDraft.staffProfileId !== profile.id) return null;
        const fields = normalizeDraft(editDraft);
        if (!fields.givenName || !fields.familyName) {
          setMutationError("Escribe el nombre y los apellidos.");
          return null;
        }
        return makeOwnerStaffCommand({ operation, organizationId, staffProfileId: profile.id, ...fields, version: editDraft.version }, idempotencyKey);
      }
      return makeOwnerStaffCommand({ operation, organizationId, staffProfileId: profile.id, version: profile.version }, idempotencyKey);
    } catch {
      setMutationError(NOT_SENT);
      return null;
    }
  }

  async function startCommand(operation: OwnerStaffOperation, profile?: OwnerStaffProfile) {
    if (!canWrite || commandFlowRef.current) return;
    commandFlowRef.current = true;
    setBusy(true);
    setMutationError("");
    setNotice("");
    try {
      const result = await withOwnerStaffCommandLock(organizationId, async () => {
        const storage = availableStorage();
        if (!storage) return { kind: "storage-unavailable" as const };
        const current = readOwnerStaffCommand(storage, organizationId);
        if (current.kind === "pending") return { kind: "pending" as const, command: current.command };
        if (current.kind === "invalid" || current.kind === "unavailable") return { kind: current.kind };
        const idempotencyKey = newIdempotencyKey();
        if (!idempotencyKey) return { kind: "key-unavailable" as const };
        const command = commandFor(operation, idempotencyKey, profile);
        if (!command) return { kind: "invalid-command" as const };
        if (!persistOwnerStaffCommand(storage, command)) return { kind: "persist-failed" as const };
        setPendingCommand(command);
        await executeCommandUnderLock(command, storage);
        return { kind: "finished" as const };
      });

      if (result.status === "busy") {
        setMutationError(OTHER_TAB);
        return;
      }
      if (result.status === "unsupported") {
        setJournalState("blocked");
        setMutationError(OLD_BROWSER);
        return;
      }

      const value = result.value;
      if (value.kind === "pending") {
        setPendingCommand(value.command);
        setJournalState("ready");
        setMutationError("");
      } else if (value.kind === "invalid" || value.kind === "unavailable" || value.kind === "storage-unavailable") {
        setJournalState("blocked");
        setMutationError(CANNOT_KEEP);
      } else if (value.kind === "key-unavailable") {
        setMutationError(NOT_SENT);
      } else if (value.kind === "persist-failed") {
        setJournalState("blocked");
        setMutationError(CANNOT_KEEP);
      }
    } finally {
      commandFlowRef.current = false;
      if (mountedRef.current) setBusy(false);
    }
  }

  async function retryPendingCommand() {
    if (!pendingCommand || commandFlowRef.current) return;
    const expected = pendingCommand;
    commandFlowRef.current = true;
    setBusy(true);
    setChecking(true);
    setMutationError("");
    setNotice("");
    try {
      const result = await withOwnerStaffCommandLock(organizationId, async () => {
        const storage = availableStorage();
        if (!storage) return { kind: "storage-unavailable" as const };
        const current = readOwnerStaffCommand(storage, organizationId);
        if (current.kind === "none") return { kind: "resolved-elsewhere" as const };
        if (current.kind === "invalid" || current.kind === "unavailable") return { kind: current.kind };
        if (!sameOwnerStaffCommandRequest(current.command, expected)) {
          return { kind: "different-command" as const, command: current.command };
        }
        setPendingCommand(current.command);
        await executeCommandUnderLock(current.command, storage);
        return { kind: "finished" as const };
      });

      if (result.status === "busy") {
        setMutationError(OTHER_TAB);
        return;
      }
      if (result.status === "unsupported") {
        setJournalState("blocked");
        setMutationError(OLD_BROWSER);
        return;
      }
      const value = result.value;
      if (value.kind === "resolved-elsewhere") {
        setPendingCommand(null);
        setJournalState("ready");
        setMutationError("");
        setRefreshKey((current) => current + 1);
      } else if (value.kind === "different-command") {
        setPendingCommand(value.command);
        setJournalState("ready");
        setMutationError("");
      } else if (value.kind === "invalid" || value.kind === "unavailable" || value.kind === "storage-unavailable") {
        setJournalState("blocked");
        setMutationError(CANNOT_KEEP);
      }
    } finally {
      commandFlowRef.current = false;
      if (mountedRef.current) {
        setBusy(false);
        setChecking(false);
      }
    }
  }

  function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canWrite) return;
    void startCommand("create");
  }

  function submitEdit(event: FormEvent<HTMLFormElement>, profile: OwnerStaffProfile) {
    event.preventDefault();
    if (!canWrite) return;
    void startCommand("update", profile);
  }

  function startTransition(operation: "archive" | "reactivate", profile: OwnerStaffProfile) {
    if (!canWrite) return;
    void startCommand(operation, profile);
  }

  function updateCreateDraft(field: keyof NameDraft, value: string) {
    setCreateDraft((current) => ({ ...current, [field]: value }));
  }

  function updateEditDraft(field: keyof NameDraft, value: string) {
    setEditDraft((current) => current ? { ...current, [field]: value } : current);
  }

  const archived = status === "archived";
  const nobody = listState === "ready" && items.length === 0;
  const add = () => {
    setMutationError("");
    setNotice("");
    setAdding(true);
  };
  const edit = (profile: OwnerStaffProfile) => {
    setMutationError("");
    setNotice("");
    setEditDraft({
      staffProfileId: profile.id,
      version: profile.version,
      givenName: profile.givenName,
      familyName: profile.familyName,
      preferredName: profile.preferredName ?? "",
    });
  };
  const show = (next: OwnerStaffStatus) => {
    setNotice("");
    setStatus(next);
  };
  const addButton = (
    <ClubButton disabled={!canWrite} onClick={add}>
      Añadir a alguien
    </ClubButton>
  );
  const inviteLink = clubHref ? (
    <ClubButton asChild tone="ghost" className="max-sm:px-0">
      <Link href={clubHref} className="underline">
        Invitar desde Club
      </Link>
    </ClubButton>
  ) : null;
  // Something half done comes first: it is settled on the page, with nothing open on top.
  const halfDone = busy && !checking ? null : pendingCommand;
  const dialog = halfDone ? null : editDraft ? "edit" : adding ? "add" : null;
  const edited = editDraft ? items.find(({ id }) => id === editDraft.staffProfileId) : undefined;
  const problem = mutationError ? (
    <p role="alert" className="font-semibold text-club-due">
      {mutationError}
    </p>
  ) : null;

  return (
    <>
      <ClubNotice onClose={() => setNotice("")}>{notice}</ClubNotice>

      {halfDone ? (
        <section
          aria-labelledby="owner-staff-pending-title"
          className="mb-5 grid justify-items-start gap-3 rounded-[26px] bg-club-fill p-5 sm:p-6"
        >
          <h2 id="owner-staff-pending-title" className="text-2xl font-bold">
            No sabemos si se ha guardado
          </h2>
          <p>
            Se quedó a medias {HALF_DONE[halfDone.operation](commandName(halfDone, items))}. Compruébalo antes de
            seguir: si ya estaba, no se hará dos veces.
          </p>
          {problem}
          <ClubButton disabled={busy || journalState !== "ready"} onClick={() => void retryPendingCommand()}>
            {busy ? "Comprobando…" : "Comprobar"}
          </ClubButton>
        </section>
      ) : dialog ? null : problem ? (
        <div className="mb-5">{problem}</div>
      ) : null}

      {nobody ? (
        archived ? (
          <EmptyStage of="club" as="h1" title="Nadie se ha ido del equipo">
            <p>Cuando quites a alguien, su ficha se queda aquí por si vuelve.</p>
          </EmptyStage>
        ) : (
          <EmptyStage
            of="club"
            as="h1"
            title="Añade a quien aún no usa la app"
            actions={
              <>
                {addButton}
                {inviteLink}
              </>
            }
          >
            <p>Con su nombre basta para tener a alguien en el equipo. Ahora mismo no hay nadie sin cuenta.</p>
          </EmptyStage>
        )
      ) : (
        <StageHeader of="club" title={listState === "ready" ? headingOf(items.length, Boolean(nextCursor), archived) : "Equipo"}>
          {archived ? (
            <p className="mt-2 max-w-[42ch] text-lg leading-snug">Si alguien vuelve, devuélvele su sitio con un toque.</p>
          ) : (
            <>
              <p className="mt-2 max-w-[42ch] text-lg leading-snug">
                Están en el equipo, pero no entran en la app. Quien ya entra sale en Club.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {addButton}
                {inviteLink}
              </div>
            </>
          )}
        </StageHeader>
      )}

      {listState === "loading" ? (
        <p role="status" className="py-8 text-club-soft">
          Un momento…
        </p>
      ) : null}
      {listError ? (
        <div role="alert" className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl border border-club-line px-4 py-3">
          <p className="min-w-[200px] flex-1">{listError}</p>
          <ClubButton tone="soft" onClick={() => setRefreshKey((value) => value + 1)}>
            Volver a intentarlo
          </ClubButton>
        </div>
      ) : null}

      {listState === "ready" && items.length > 0 ? (
        <ul aria-label={archived ? "Ya no están en el equipo" : "Personas del equipo"} className="mt-4">
          {items.map((profile) => {
            const name = displayName(profile);
            return (
              <li key={profile.id} className="border-t border-club-line first:border-0">
                <article
                  aria-labelledby={`owner-staff-${profile.id}-name`}
                  className="flex min-h-[76px] flex-wrap items-center gap-x-4 gap-y-2 py-3"
                >
                  <TeamFace person={{ key: profile.id, name }} />
                  <div className="min-w-0 flex-1">
                    <h2 id={`owner-staff-${profile.id}-name`} className="break-words text-[19px] font-semibold leading-snug">
                      {name}
                    </h2>
                    {profile.preferredName ? (
                      <p className="break-words text-club-soft">En el club: {profile.preferredName}</p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-1 max-sm:w-full max-sm:pl-[72px]">
                    {profile.isActive ? (
                      <>
                        <ClubButton
                          tone="soft"
                          disabled={!canWrite}
                          aria-label={`Cambiar el nombre de ${name}`}
                          onClick={() => edit(profile)}
                        >
                          Cambiar
                        </ClubButton>
                        <ClubButton
                          tone="ghost"
                          className="font-medium text-club-soft"
                          disabled={!canWrite}
                          aria-label={`Quitar del equipo a ${name}`}
                          onClick={() => startTransition("archive", profile)}
                        >
                          Quitar
                        </ClubButton>
                      </>
                    ) : (
                      <ClubButton
                        tone="soft"
                        disabled={!canWrite}
                        aria-label={`Devolver al equipo a ${name}`}
                        onClick={() => startTransition("reactivate", profile)}
                      >
                        Devolver al equipo
                      </ClubButton>
                    )}
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      ) : null}
      {listState === "ready" && nextCursor ? (
        <ClubButton tone="soft" className="mt-4 w-full" disabled={loadingMore} onClick={() => void loadMore()}>
          {loadingMore ? "Cargando…" : "Ver más"}
        </ClubButton>
      ) : null}
      {/* The notice lies over the end of the page: there is room to bring this above it. */}
      <p className={notice ? "mt-6 pb-24" : "mt-6"}>
        <button
          type="button"
          onClick={() => show(archived ? "active" : "archived")}
          className="min-h-11 font-semibold text-club-soft underline-offset-4 hover:text-club-ink hover:underline"
        >
          {archived ? "Volver al equipo" : "Ver quién ya no está"}
        </button>
      </p>

      <ClubDialog
        open={dialog === "add"}
        onClose={() => {
          if (!busy) setAdding(false);
        }}
        label="Añadir a alguien al equipo"
        className="m-auto max-h-[calc(100dvh-24px)]"
      >
        <form onSubmit={submitCreate} className="grid grid-cols-[minmax(0,1fr)] gap-4 p-4 sm:p-6">
          <h2 className="text-[28px] font-bold">Añadir al equipo</h2>
          <NameFields draft={createDraft} disabled={!canWrite} onChange={updateCreateDraft} />
          {problem}
          <p className="flex flex-wrap gap-2">
            <ClubButton type="submit" disabled={!canWrite}>
              {busy ? "Guardando…" : "Añadir"}
            </ClubButton>
            <ClubButton tone="ghost" disabled={busy} onClick={() => setAdding(false)}>
              Cancelar
            </ClubButton>
          </p>
          <p className="text-club-soft">Solo se guarda su nombre. Para que entre en la app, después mándale una invitación.</p>
        </form>
      </ClubDialog>
      <ClubDialog
        open={dialog === "edit"}
        onClose={() => {
          if (!busy) setEditDraft(null);
        }}
        label="Cambiar el nombre"
        className="m-auto max-h-[calc(100dvh-24px)]"
      >
        {editDraft ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (edited) submitEdit(event, edited);
            }}
            className="grid grid-cols-[minmax(0,1fr)] gap-4 p-4 sm:p-6"
          >
            <h2 className="text-[28px] font-bold">Cambiar el nombre</h2>
            <NameFields draft={editDraft} disabled={!canWrite} onChange={updateEditDraft} />
            {problem}
            <p className="flex flex-wrap gap-2">
              <ClubButton type="submit" disabled={!canWrite || !edited}>
                {busy ? "Guardando…" : "Guardar"}
              </ClubButton>
              <ClubButton tone="ghost" disabled={busy} onClick={() => setEditDraft(null)}>
                Cancelar
              </ClubButton>
            </p>
          </form>
        ) : null}
      </ClubDialog>
    </>
  );
}
