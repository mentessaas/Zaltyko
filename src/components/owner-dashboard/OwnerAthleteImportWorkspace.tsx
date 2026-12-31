"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";

import {
  ATHLETE_IMPORT_FIELD_LABELS,
  ATHLETE_IMPORT_FIELDS,
  REQUIRED_IMPORT_FIELDS,
  athleteImportIssuesCsv,
  athleteImportTemplateCsv,
  type AthleteImportField,
  type AthleteImportMapping,
} from "@/modules/athlete-import/domain/athlete-import-rows";

import { athleteImportTemplateXlsx } from "./athlete-import-template";
import { ClubButton } from "@/components/club/controls";
import { StageHeader } from "@/components/club/EmptyStage";
import { fieldClass } from "@/components/club/schedule/fields";

const PREVIEW_ENDPOINT = "/api/v1/owner/athlete-import/preview";
const CONFIRM_ENDPOINT = "/api/v1/owner/athlete-import/confirm";

type RowStatus = "create" | "error" | "duplicate" | "skipped";

type PreviewRow = {
  row: number;
  status: RowStatus;
  issues: Array<{ severity: "error" | "warning"; field: string | null; code: string; message: string }>;
  values: {
    givenName: string;
    familyName: string;
    dateOfBirth: string | null;
    group: string | null;
    guardianName: string | null;
    guardianEmail: string | null;
    guardianPhone: string | null;
  };
};

export type AthleteImportPreviewResponse = {
  format: "csv" | "xlsx";
  headers: string[];
  mapping: AthleteImportMapping;
  mappingProblems: string[];
  hiddenRows: number[];
  rows: PreviewRow[];
  summary: {
    total: number;
    toCreate: number;
    errors: number;
    duplicates: number;
    skipped: number;
    withWarnings: number;
    newFamilies: number;
    newTutors: number;
    groupMemberships: number;
  };
  plan: { current: number; limit: number | null; readOnly: boolean };
  canConfirm: boolean;
  previewToken: string;
};

type ImportResult = {
  batchId: string;
  created: Array<{ row: number; athleteId: string }>;
  skipped: Array<{ row: number; code: string; message: string }>;
  replayed: boolean;
};

async function readProblem(response: Response, fallback: string): Promise<string> {
  const payload = (await response.json().catch(() => null)) as { detail?: unknown } | null;
  return typeof payload?.detail === "string" ? payload.detail : fallback;
}

function download(name: string, content: string | Uint8Array<ArrayBuffer>, type = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function newKey(): string {
  return `owner-athlete-import:${crypto.randomUUID()}`;
}

export function OwnerAthleteImportWorkspace({
  organizationId,
}: {
  organizationId: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<AthleteImportPreviewResponse | null>(null);
  const [mapping, setMapping] = useState<AthleteImportMapping | null>(null);
  const [mappingDirty, setMappingDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);
  // One key per previewed file and mapping: a retry after a lost response
  // replays the same import instead of creating it twice.
  const [confirmKey, setConfirmKey] = useState<{ token: string; key: string } | null>(null);
  const [legalConfirmed, setLegalConfirmed] = useState(false);
  const query = `?organizationId=${encodeURIComponent(organizationId)}`;

  const problemRows = useMemo(
    () => (preview?.rows ?? []).filter((row) => row.status !== "create"),
    [preview]
  );

  async function requestPreview(nextMapping: AthleteImportMapping | null, source = file) {
    if (!source) return;
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const form = new FormData();
      form.set("file", source);
      if (nextMapping) form.set("mapping", JSON.stringify(nextMapping));
      const response = await fetch(`${PREVIEW_ENDPOINT}${query}`, { method: "POST", body: form });
      if (!response.ok) {
        setPreview(null);
        setError(await readProblem(response, "No hemos podido leer el archivo. Míralo y vuelve a elegirlo."));
        return;
      }
      const payload = (await response.json()) as { data: AthleteImportPreviewResponse };
      setPreview(payload.data);
      setMapping(payload.data.mapping);
      setMappingDirty(false);
    } catch {
      setError("No hay conexión. Vuelve a intentarlo cuando la recuperes.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmImport() {
    if (!preview || !file || !mapping || !preview.canConfirm || !legalConfirmed) return;
    const key =
      confirmKey && confirmKey.token === preview.previewToken ? confirmKey.key : newKey();
    setConfirmKey({ token: preview.previewToken, key });
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("mapping", JSON.stringify(mapping));
      form.set("previewToken", preview.previewToken);
      form.set("legalBasisConfirmed", "true");
      const response = await fetch(`${CONFIRM_ENDPOINT}${query}`, {
        method: "POST",
        headers: { "Idempotency-Key": key },
        body: form,
      });
      if (!response.ok) {
        setError(await readProblem(response, "No se ha podido hacer. No se ha añadido a nadie."));
        return;
      }
      const payload = (await response.json()) as { data: ImportResult };
      setResult(payload.data);
    } catch {
      setError(
        "Se ha cortado la conexión. Vuelve a pulsar «Añadir»: nadie saldrá dos veces."
      );
    } finally {
      setBusy(false);
    }
  }

  function updateMapping(field: AthleteImportField, value: string) {
    if (!mapping) return;
    setMapping({ ...mapping, [field]: value === "" ? null : Number(value) });
    setMappingDirty(true);
  }

  const summary = preview?.summary;
  const gymnastsHref = `/owner/athletes?organizationId=${encodeURIComponent(organizationId)}`;
  const girls = (count: number) => plural(count, "gimnasta", "gimnastas");
  const readable = preview && preview.mappingProblems.length === 0 ? preview : null;
  // Without that column nobody has it: saying it of each one would hide what is worth a look.
  const worth = (code: string) => code !== "RELATIONSHIP_DEFAULT" || mapping?.guardianRelationship != null;
  const noted = (readable?.rows ?? [])
    .map((row) => ({ ...row, issues: row.issues.filter(({ code }) => worth(code)) }))
    .filter((row) => row.status === "create" && row.issues.length > 0);

  /** Choosing the file is asking for it to be read: there is nothing else to press. */
  const picker = (label: string, tone: string) => (
    <label
      aria-disabled={busy}
      className={`inline-flex min-h-12 cursor-pointer items-center rounded-[14px] px-5 font-bold focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-club-ink aria-disabled:opacity-55 ${tone}`}
    >
      {busy && !preview ? "Leyendo…" : label}
      <input
        ref={inputRef}
        type="file"
        accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        disabled={busy}
        className="sr-only"
        onChange={(event) => {
          const chosen = event.target.files?.[0] ?? null;
          // The same file again, already put right in Excel, is also a choice.
          event.target.value = "";
          if (!chosen) return;
          setFile(chosen);
          setPreview(null);
          setMapping(null);
          setResult(null);
          setConfirmKey(null);
          setLegalConfirmed(false);
          setError("");
          void requestPreview(null, chosen);
        }}
      />
    </label>
  );
  const problem = error ? (
    <p role="alert" className="mt-5 font-semibold text-club-due">
      {error}
    </p>
  ) : null;

  if (result) {
    return (
      <>
        <StageHeader of="gimnastas" title={result.created.length ? `${girls(result.created.length)} ya ${result.created.length === 1 ? "está" : "están"} en tu club` : "No se ha añadido a nadie"}>
          <ClubButton asChild className="mt-4">
            <Link href={gymnastsHref}>Ver a tus gimnastas</Link>
          </ClubButton>
        </StageHeader>
        {result.skipped.length > 0 ? (
          <section role="status" aria-labelledby="athlete-import-left" className="mt-8">
            <h2 id="athlete-import-left" className="mb-1 text-2xl font-bold">
              {result.skipped.length === 1 ? "Una se ha quedado fuera" : `${result.skipped.length} se han quedado fuera`}
            </h2>
            <ul>
              {result.skipped.map((item) => (
                <li key={item.row} className="border-t border-club-line py-3 first:border-0">
                  <b className="block break-words font-semibold">{nameOf(preview?.rows.find(({ row }) => row === item.row)?.values) || `Fila ${item.row}`}</b>
                  {item.message}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </>
    );
  }

  if (!preview || !mapping || !summary) {
    return (
      <>
        <StageHeader of="gimnastas" title="Trae tu lista de Excel">
          <p className="mt-2 max-w-[44ch] text-lg leading-snug">Primero te enseñamos lo que hemos leído. No se guarda nada hasta que digas que sí.</p>
          <div className="mt-4">{picker("Elegir el archivo", "bg-club-go text-club-go-ink")}</div>
        </StageHeader>
        <p role="status" className="sr-only">
          {busy ? "Leyendo tu archivo…" : ""}
        </p>
        {problem}
        <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-8 lg:grid-cols-2">
          <section aria-labelledby="athlete-import-what">
            <h2 id="athlete-import-what" className="mb-2 text-2xl font-bold">
              Qué tiene que llevar
            </h2>
            <ul className="grid list-disc gap-1.5 pl-5">
              <li>Su nombre y sus apellidos. Lo demás es opcional.</li>
              <li>Si las tienes: su fecha de nacimiento, su grupo y el nombre, correo y teléfono de su madre o su padre.</li>
              <li>El teléfono, como lo tengas. Si es de otro país, con su prefijo.</li>
              <li>Hasta 1.000 gimnastas en cada archivo, de Excel (.xlsx) o CSV.</li>
            </ul>
          </section>
          <section aria-labelledby="athlete-import-template">
            <h2 id="athlete-import-template" className="mb-2 text-2xl font-bold">
              ¿No tienes una lista?
            </h2>
            <p className="mb-3">Descarga esta hoja, rellénala y elígela aquí.</p>
            <p className="flex flex-wrap items-center gap-2">
              <ClubButton
                tone="soft"
                onClick={() =>
                  void athleteImportTemplateXlsx().then(
                    (bytes) =>
                      download(
                        "plantilla-gimnastas-zaltyko.xlsx",
                        bytes,
                        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                      ),
                    () => setError("No hemos podido preparar la hoja de Excel. Prueba con la de CSV.")
                  )
                }
              >
                Hoja de Excel
              </ClubButton>
              <ClubButton tone="ghost" onClick={() => download("plantilla-gimnastas-zaltyko.csv", athleteImportTemplateCsv())}>
                En CSV
              </ClubButton>
            </p>
          </section>
        </div>
      </>
    );
  }

  const left = summary.total - summary.toCreate;
  return (
    <>
      <StageHeader
        of="gimnastas"
        title={!readable ? "No encontramos alguna columna" : summary.toCreate ? `Vas a añadir ${girls(summary.toCreate)}` : "No hay nadie que añadir"}
      >
        {readable ? (
          <p className="mt-2 max-w-[48ch] text-lg leading-snug" data-testid="athlete-import-summary">
            {[
              summary.newFamilies ? `con ${plural(summary.newFamilies, "familia nueva", "familias nuevas")}` : "",
              summary.groupMemberships ? `${summary.groupMemberships} ${summary.groupMemberships === 1 ? "va" : "van"} a su grupo` : "",
              left ? `${left} de ${summary.total} ${left === 1 ? "se queda" : "se quedan"} fuera` : "",
            ]
              .filter(Boolean)
              .join(", ")
              .replace(/^./, (letter) => letter.toUpperCase())
              .concat(".")
              .replace(/^\.$/, "Está todo bien.")}
          </p>
        ) : (
          <p className="mt-2 max-w-[44ch] text-lg leading-snug">Dinos abajo en qué columna de tu archivo está cada cosa.</p>
        )}
        {file ? <p className="mt-2 break-all">{file.name}</p> : null}
      </StageHeader>
      {problem}

      {readable?.plan.readOnly ? (
        <p role="alert" className="mt-5 font-semibold text-club-due">
          Tu club pasa de lo que incluye su plan. Hay que arreglarlo antes de añadir a nadie.{" "}
          <Link href={`/owner/subscription?organizationId=${encodeURIComponent(organizationId)}`} className="underline">
            Ver el plan
          </Link>
        </p>
      ) : null}
      {readable && !readable.plan.readOnly && readable.plan.limit !== null ? (
        <p className="mt-5 text-club-soft">
          En tu plan caben {readable.plan.limit} gimnastas y ya tienes {readable.plan.current}.
        </p>
      ) : null}
      {preview.hiddenRows.length > 0 ? (
        <p role="note" className="mt-5 rounded-2xl bg-club-fill px-4 py-3">
          {preview.hiddenRows.length === 1 ? "Hay una fila escondida" : `Hay ${preview.hiddenRows.length} filas escondidas`} en tu Excel y no {preview.hiddenRows.length === 1 ? "se añade" : "se añaden"}:{" "}
          {preview.hiddenRows.slice(0, 20).join(", ")}
          {preview.hiddenRows.length > 20 ? "…" : ""}. Si las quieres, enséñalas en Excel y vuelve a elegir el archivo.
        </p>
      ) : null}

      <details open={!readable || mappingDirty || undefined} className="mt-5 rounded-[26px] border border-club-line px-5 sm:px-6">
        <summary className="flex min-h-14 cursor-pointer items-center font-semibold">¿Algo está en otra columna?</summary>
        <div className="grid gap-4 pb-5">
          {preview.mappingProblems.length > 0 ? (
            <ul role="alert" className="grid gap-1 font-semibold text-club-due">
              {preview.mappingProblems.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ATHLETE_IMPORT_FIELDS.map((field) => (
              <label key={field} className="grid gap-1.5 font-semibold">
                {ATHLETE_IMPORT_FIELD_LABELS[field]}
                <select
                  className={fieldClass}
                  value={mapping[field] === null ? "" : String(mapping[field])}
                  required={REQUIRED_IMPORT_FIELDS.includes(field)}
                  disabled={busy}
                  onChange={(event) => updateMapping(field, event.target.value)}
                >
                  <option value="">No la tengo</option>
                  {preview.headers.map((header, index) => (
                    <option key={`${header}-${index}`} value={String(index)}>
                      {header || `Columna ${index + 1}`}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          {mappingDirty ? (
            <p>
              <ClubButton disabled={busy} onClick={() => void requestPreview(mapping)}>
                {busy ? "Leyendo…" : "Leerlo otra vez"}
              </ClubButton>
            </p>
          ) : null}
        </div>
      </details>

      {readable ? (
        <>
          {problemRows.length > 0 ? (
            <section aria-labelledby="athlete-import-left" className="mt-8">
              <h2 id="athlete-import-left" className="mb-1 text-2xl font-bold">
                {problemRows.length === 1 ? "Una se queda fuera" : `${problemRows.length} se quedan fuera`}
              </h2>
              <p className="text-club-soft">Puedes añadir a las demás ahora, arreglar estas en tu archivo y volver a elegirlo: nadie se repite.</p>
              <Rows rows={problemRows} />
              <ClubButton
                tone="soft"
                className="mt-2"
                onClick={() =>
                  download(
                    "filas-a-revisar.csv",
                    athleteImportIssuesCsv(
                      problemRows.map((row) => ({
                        row: row.row,
                        values: row.values,
                        messages: row.issues.filter((item) => item.severity === "error").map((item) => item.message),
                      }))
                    )
                  )
                }
              >
                Descargar solo estas
              </ClubButton>
            </section>
          ) : null}
          {noted.length > 0 ? (
            <section aria-labelledby="athlete-import-noted" className="mt-8">
              <h2 id="athlete-import-noted" className="mb-1 text-2xl font-bold">
                Entran, pero míralas
              </h2>
              <Rows rows={noted} />
            </section>
          ) : null}
          {summary.toCreate ? (
            <details className="mt-8 rounded-[26px] border border-club-line px-5 sm:px-6">
              <summary className="flex min-h-14 cursor-pointer items-center font-semibold">Ver a las {summary.toCreate} que entran</summary>
              <div className="pb-3">
                <Rows rows={readable.rows.filter((row) => row.status === "create")} quiet />
              </div>
            </details>
          ) : null}

          <section aria-label="Añadirlas" className="mt-8 grid justify-items-start gap-4 rounded-[26px] bg-club-fill p-5 sm:p-6">
            {summary.toCreate ? (
              <label className="flex min-h-11 cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  className="mt-0.5 h-6 w-6 shrink-0 accent-[var(--club-go)]"
                  checked={legalConfirmed}
                  disabled={busy}
                  onChange={(event) => setLegalConfirmed(event.target.checked)}
                />
                <span>Declaro que tengo base legal para tratar estos datos y que he informado a las familias.</span>
              </label>
            ) : null}
            <p className="flex flex-wrap items-center gap-2">
              {summary.toCreate ? (
                <ClubButton
                  disabled={!preview.canConfirm || mappingDirty || busy || !legalConfirmed}
                  onClick={() => void confirmImport()}
                >
                  {busy ? "Un momento…" : `Añadir ${girls(summary.toCreate)}`}
                </ClubButton>
              ) : null}
              {picker("Elegir otro archivo", "bg-club-bg text-club-ink")}
            </p>
            {mappingDirty ? (
              <p className="text-club-soft">Has cambiado una columna: pulsa antes «Leerlo otra vez».</p>
            ) : !legalConfirmed && preview.canConfirm && summary.toCreate ? (
              <p className="text-club-soft">Marca la casilla para poder añadirlas.</p>
            ) : null}
          </section>
        </>
      ) : (
        <p className="mt-5">{picker("Elegir otro archivo", "bg-club-fill text-club-ink")}</p>
      )}
    </>
  );
}

const nameOf = (values: PreviewRow["values"] | undefined) => (values ? `${values.givenName} ${values.familyName}`.trim() : "");

/** Who each row is, and what happens with her. */
function Rows({ rows, quiet = false }: { rows: readonly PreviewRow[]; quiet?: boolean }) {
  return (
    <ul>
      {rows.map(({ row, values, issues }) => (
        <li key={row} className="border-t border-club-line py-3 first:border-0">
          <p className="flex flex-wrap items-baseline gap-x-3">
            <b className="break-words text-[17px] font-semibold">
              {nameOf(values) || "Sin nombre"}
            </b>
            <span className="text-club-soft">fila {row}</span>
          </p>
          <p className="break-words text-club-soft">
            {[
              values.dateOfBirth ? `nació el ${values.dateOfBirth.split("-").reverse().join("/")}` : "",
              values.group ?? "",
              values.guardianName ? `con ${values.guardianName}` : "",
            ]
              .filter(Boolean)
              .join(", ")}
          </p>
          {quiet
            ? null
            : issues.map((item) => (
                <p key={`${item.code}-${item.field ?? ""}`} className={item.severity === "error" ? "font-semibold text-club-due" : "font-semibold"}>
                  {item.message}
                </p>
              ))}
        </li>
      ))}
    </ul>
  );
}
