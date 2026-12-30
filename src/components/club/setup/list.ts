/**
 * The list of gymnasts while the director corrects it, before anything is
 * saved. The server reads what she pastes; here it only becomes rows that can
 * be moved, and then the same table a spreadsheet would send.
 */

import { nameKey } from "@/modules/athlete-import/domain/athlete-import-rows";

/** What the preview of the import says of each line (docs/producto/importacion-excel.md). */
export interface ReadLine {
  row: number;
  status: "create" | "error" | "duplicate" | "skipped";
  issues: ReadonlyArray<{ severity: "error" | "warning"; code: string; message: string }>;
  values: {
    givenName: string;
    familyName: string;
    dateOfBirth: string | null;
    group: string | null;
    guardianGivenName: string | null;
    guardianFamilyName: string | null;
    guardianRelationship: string | null;
    guardianEmail: string | null;
    guardianPhone: string | null;
  };
}

export interface ListRow extends Omit<ReadLine["values"], "group"> {
  id: number;
  /** Empty: in no group yet. */
  group: string;
  /** What her list says that she pays, as written. */
  fee?: string;
}

export interface Left {
  row: number;
  name: string;
  why: string;
}

/**
 * The groups are created right after, so a group that does not exist yet is not a problem here. Nor is one gymnast more than the
 * plan holds: the whole list stays and the screen offers how to go on with it.
 */
const LATER = new Set(["GROUP_NOT_FOUND", "PLAN_LIMIT"]);
/** Something she wrote that will not be stored: the only warnings the rack does not show by itself. */
const NOT_STORED = new Set(["CONTACT_NOT_IMPORTED", "TEXT_NOT_IMPORTED", "BIRTH_YEAR_ONLY", "PHONE_NOT_READ", "EMAIL_NOT_READ"]);

/** Two groups with the same key are the same group for the server. */
export const plain = nameKey;
/** A group needs two letters: "A" is "Grupo A", from the first moment. */
export const groupName = (written: string) => {
  const name = written.trim().replace(/\s+/g, " ").slice(0, 120);
  return name.length === 1 ? `Grupo ${name}` : name;
};

export function readList(lines: readonly ReadLine[], fees: Readonly<Record<number, string>> = {}): {
  rows: ListRow[];
  /** Lines that will not be saved, with why. */
  left: Left[];
  /** Saved, but without something she wrote. */
  notes: Left[];
} {
  const rows: ListRow[] = [];
  const left: Left[] = [];
  const notes: Left[] = [];
  for (const { row, status, issues, values } of lines) {
    const name = `${values.givenName} ${values.familyName}`.trim();
    const why = issues.find(({ severity, code }) => severity === "error" && !LATER.has(code));
    if (why || !values.givenName || status === "duplicate" || status === "skipped") {
      const said = why ?? issues.find(({ code }) => !LATER.has(code));
      left.push({
        row,
        name: name || `Línea ${row}`,
        why: said?.message ?? (status === "duplicate" ? "Ya está en el club." : "No se ha podido leer."),
      });
      continue;
    }
    rows.push({ id: row, ...values, group: groupName(values.group ?? ""), ...(fees[row] ? { fee: fees[row] } : {}) });
    for (const { code, message } of issues) if (NOT_STORED.has(code)) notes.push({ row, name, why: message });
  }
  // "base-1" and "Base 1" are the same group: the first spelling stays.
  const spelling = new Map<string, string>();
  for (const row of rows) {
    if (!row.group) continue;
    const key = plain(row.group);
    if (!spelling.has(key)) spelling.set(key, row.group);
    row.group = spelling.get(key)!;
  }
  return { rows, left, notes };
}

/** What her list has and is not kept, said once and not line by line. */
export function unusedColumns(headers: readonly string[], mapping: Readonly<Record<string, number | null>>, fee?: number): string | null {
  const used = new Set([...Object.values(mapping), fee ?? null]);
  const names = headers.flatMap((title, index) => (title.trim() && !used.has(index) ? [title.trim()] : []));
  if (!names.length) return null;
  const said = names.map((name) => `«${name.slice(0, 40)}»`);
  const list = said.length > 1 ? `${said.slice(0, -1).join(", ")} y ${said.at(-1)}` : said[0];
  const money = names.some((name) => /cuota|precio|mensualidad|importe|tarifa|€|euros/i.test(name));
  return `No usamos ${said.length > 1 ? "las columnas" : "la columna"} ${list} de tu lista.${money ? " Lo que paga cada grupo lo pones después, en Cobros." : ""}`;
}

/** In the order of the list; who has no group goes last. */
export function groupNames(rows: readonly ListRow[]): string[] {
  const names = [...new Set(rows.map(({ group }) => group))];
  return [...names.filter(Boolean), ...(names.includes("") ? [""] : [])];
}

/** Rhythmic when it says so; otherwise what the club trains first, which comes first. */
export function guessProgram(group: string, programs: ReadonlyArray<{ id: string; name: string }>): string | undefined {
  const words = plain(group);
  const said = programs.find(({ name }) =>
    plain(name)
      .split(" ")
      .some((word) => word.length > 4 && word !== "gimnasia" && words.includes(word))
  );
  return (said ?? programs[0])?.id;
}

const TITLES = [
  "Nombre",
  "Apellidos",
  "Fecha de nacimiento",
  "Grupo",
  "Nombre del tutor",
  "Apellidos del tutor",
  "Parentesco",
  "Email del tutor",
  "Teléfono del tutor",
];

/** As the import reads them back. */
const RELATIONSHIPS: Record<string, string> = {
  parent: "madre",
  legal_guardian: "tutor legal",
  foster_guardian: "acogida",
  other: "otro",
};

/** The same file the import takes from a spreadsheet: titles and quoted cells. */
export function toTable(rows: readonly ListRow[]): string {
  const cell = (value: string | null) => `"${(value ?? "").replace(/"/g, '""')}"`;
  return [
    TITLES.map(cell).join(";"),
    ...rows.map((row) =>
      [
        row.givenName,
        row.familyName,
        row.dateOfBirth,
        row.group,
        row.guardianGivenName,
        row.guardianFamilyName,
        row.guardianRelationship && (RELATIONSHIPS[row.guardianRelationship] ?? "otro"),
        row.guardianEmail,
        row.guardianPhone,
      ]
        .map(cell)
        .join(";")
    ),
  ].join("\r\n");
}

export const many = (count: number, one: string, more: string) => `${count} ${count === 1 ? one : more}`;

type List = ReturnType<typeof readList>;

/** What she pastes afterwards joins what she has already corrected; nothing of that is lost. */
export function addToList(have: List, more: List): List {
  const nameOf = ({ givenName, familyName }: ListRow) => plain(`${givenName} ${familyName}`);
  const known = new Set(have.rows.map(nameOf));
  const last = Math.max(0, ...have.rows.map(({ id }) => id));
  const names = groupNames(have.rows);
  const rows: ListRow[] = [];
  const left: Left[] = [...more.left];
  for (const row of more.rows) {
    if (known.has(nameOf(row))) {
      left.push({ row: row.id, name: `${row.givenName} ${row.familyName}`, why: "Ya la tienes en la lista." });
      continue;
    }
    // The spelling already in the list stays.
    const group = names.find((name) => name && plain(name) === plain(row.group)) ?? row.group;
    rows.push({ ...row, id: last + row.id, group });
  }
  return { rows: [...have.rows, ...rows], left: [...have.left, ...left], notes: [...have.notes, ...more.notes] };
}
