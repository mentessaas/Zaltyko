/**
 * Turns pasted text into the same rows a spreadsheet gives: cells copied from
 * Excel (separated by tabs, with or without a title row) or a list written by
 * hand, as in a WhatsApp message. Pure and deterministic, so the preview and
 * the confirmation read the same text the same way.
 *
 * It never guesses in silence: a name that had to be split carries a warning,
 * and whatever is not imported is named in one.
 */
import {
  deriveImportMapping,
  type ImportIssue,
  nameKey,
  normalizeHeader,
} from "./athlete-import-rows";

export type PastedRow = Readonly<{ row: number; cells: string[] }>;
export type PastedTable = Readonly<{
  headers: string[];
  rows: PastedRow[];
  issues: ReadonlyMap<number, readonly ImportIssue[]>;
}>;

const LIST_HEADERS = ["Nombre", "Apellidos", "Fecha de nacimiento", "Grupo"];
const FULL_NAME_HEADERS = new Set([
  "nombre y apellidos",
  "nombre completo",
  "apellidos y nombre",
  "gimnasta",
  "gimnastas",
  "alumna",
  "alumno",
]);

/** «[12/9/26, 17:32] Marta: » or «12/9/26, 17:32 - Marta: », as WhatsApp copies messages. */
const CHAT_PREFIX =
  /^\[?\d{1,2}[/.]\d{1,2}[/.]\d{2,4},?\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s?[ap]\.?\s?m\.?)?\]?\s*(?:[-–]\s*)?[^:]{1,60}:\s*/iu;
/** «1. », «2) », «- », «• ». */
const LIST_MARK = /^(?:\d{1,3}\s*[.)\-ºª]+\s*|[-–—•*·]\s*)+/u;
const EMAIL = /[^\s,;<>()]+@[^\s,;<>()]+/gu;
const DATE = /(?<!\d)(?:\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|\d{4}-\d{1,2}-\d{1,2})(?!\d)/gu;
const PHONE = /\+?\d[\d\s.-]{6,}\d/gu;
/** Words that belong to the surname or name after them: «de la Fuente», «del Mar». */
const PARTICLES = new Set(["de", "del", "la", "las", "los", "da", "das", "do", "dos", "di", "van", "von", "y", "i"]);

const warning = (code: string, message: string, field: ImportIssue["field"] = null): ImportIssue => ({
  severity: "warning",
  field,
  code,
  message,
});

function tidy(value: string): string {
  return value.replace(/\s+/gu, " ").trim();
}

/** Invisible direction marks and emoji (✅, 🤸) that come with a chat message. */
function withoutChatNoise(text: string): string {
  return text
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/gu, "")
    .replace(/[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\uFE0F\u20E3]/gu, " ")
    .replace(/\u00A0/gu, " ");
}

/** Words of a name, each surname particle joined to the word it goes with. */
function nameWords(value: string): string[] {
  const words: string[] = [];
  let pending = "";
  for (const word of tidy(value).split(" ").filter(Boolean)) {
    pending = pending ? `${pending} ${word}` : word;
    if (PARTICLES.has(word.toLocaleLowerCase("es"))) continue;
    words.push(pending);
    pending = "";
  }
  if (pending) words.push(pending);
  return words;
}

/** Two surnames, as in Spain: «Ana López», «Ana López Ruiz», «María José López Ruiz». */
export function splitFullName(value: string): { givenName: string; familyName: string } {
  const words = nameWords(value);
  const given = words.length >= 4 ? words.length - 2 : 1;
  return { givenName: words.slice(0, given).join(" "), familyName: words.slice(given).join(" ") };
}

function splitWithNotice(value: string, surnamesFirst: boolean, issues: ImportIssue[]) {
  let name: { givenName: string; familyName: string };
  const comma = value.indexOf(",");
  if (comma > 0) {
    // «Pérez García, Lucía» only means one thing in a full-name cell.
    name = { givenName: tidy(value.slice(comma + 1)), familyName: tidy(value.slice(0, comma)) };
  } else if (surnamesFirst) {
    const words = nameWords(value);
    const family = words.length >= 3 ? 2 : 1;
    name = { givenName: words.slice(family).join(" "), familyName: words.slice(0, family).join(" ") };
  } else {
    name = splitFullName(value);
  }
  if (name.givenName && name.familyName) {
    issues.push(
      warning(
        "NAME_SPLIT",
        `Se toma «${name.givenName}» como nombre y «${name.familyName}» como apellidos.`,
        "familyName"
      )
    );
  }
  return name;
}

/** Table with a title row. Only a single «Nombre y apellidos» column needs work. */
function titledTable(records: PastedRow[]): PastedTable {
  const [header, ...rows] = records;
  const headers = header!.cells.map(tidy);
  const issues = new Map<number, ImportIssue[]>();
  const full = headers.findIndex((title) => FULL_NAME_HEADERS.has(normalizeHeader(title)));
  if (full < 0 || deriveImportMapping(headers).familyName !== null) return { headers, rows, issues };

  const surnamesFirst = normalizeHeader(headers[full]!) === "apellidos y nombre";
  const expand = (cells: readonly string[], given: string, family: string) => [
    ...Array.from({ length: full }, (_, index) => cells[index] ?? ""),
    given,
    family,
    ...cells.slice(full + 1),
  ];
  return {
    headers: expand(headers, "Nombre", "Apellidos"),
    rows: rows.map(({ row, cells }) => {
      const found: ImportIssue[] = [];
      const name = splitWithNotice(tidy(cells[full] ?? ""), surnamesFirst, found);
      if (found.length > 0) issues.set(row, found);
      return { row, cells: expand(cells, name.givenName, name.familyName) };
    }),
    issues,
  };
}

/** One gymnast per row, no titles: each piece is recognised by what it looks like. */
function untitledList(records: PastedRow[], fromTable: boolean, defaultGroup: string | null): PastedTable {
  const issues = new Map<number, ImportIssue[]>();
  const parsed = records.map(({ row, cells }) => {
    const found: ImportIssue[] = [];
    const contacts: string[] = [];
    const dates: string[] = [];
    const take = (pattern: RegExp, into: string[]) => (text: string) =>
      text.replace(pattern, (match) => {
        into.push(tidy(match));
        return " ";
      });
    const pieces = cells
      .map(take(EMAIL, contacts))
      .map(take(DATE, dates))
      .map(take(PHONE, contacts))
      .flatMap((text) => (fromTable ? [text] : text.split(/[,;|()]|\s[-–—]\s/u)))
      .map((text) => tidy(text.replace(/^[\s.:–—-]+|[\s.–—-]+$/gu, "")))
      .filter(Boolean);
    return { row, found, contacts, dates, pieces, line: cells.join(" ") };
  });

  // «Lucía | Pérez García» in two cells, decided once for the whole table so a
  // compound name in one row cannot shift only that row.
  const inTwoCells = parsed.filter((item) => nameWords(item.pieces[0] ?? "").length === 1 && item.pieces.length > 1);
  const separateNames = fromTable && inTwoCells.length * 2 > parsed.length;

  const rows = parsed.map(({ row, found, contacts, dates, pieces, line }) => {
    const name = pieces[0];
    let rest = pieces.slice(1);
    let givenName = "";
    let familyName = "";
    if (/:\s*$/u.test(line)) {
      found.push({
        severity: "error",
        field: null,
        code: "LINE_IS_TITLE",
        message: "Esta línea parece un título, no una gimnasta. Bórrala o elige el grupo aparte.",
      });
    }
    if (separateNames) {
      givenName = name ?? "";
      familyName = rest.shift() ?? "";
    } else if (
      !fromTable &&
      defaultGroup !== null &&
      rest.length === 1 &&
      nameKey(rest[0]!) !== nameKey(defaultGroup)
    ) {
      // The group is already chosen, so «Pérez García, Lucía» is surname, name.
      ({ givenName, familyName } = splitWithNotice(`${name}, ${rest[0]}`, false, found));
      rest = [];
    } else if (name) {
      ({ givenName, familyName } = splitWithNotice(name, false, found));
    }

    const [group = "", ...unread] = rest;
    if (contacts.length > 0) {
      found.push(
        warning(
          "CONTACT_NOT_IMPORTED",
          `No se guarda ${contacts.map((value) => `«${value}»`).join(", ")}: falta de quién es. Añade el tutor desde su ficha.`
        )
      );
    }
    unread.push(...dates.slice(1));
    if (unread.length > 0) {
      found.push(warning("TEXT_NOT_IMPORTED", `No se importa ${unread.map((value) => `«${value}»`).join(", ")}.`));
    }
    if (found.length > 0) issues.set(row, found);
    return { row, cells: [givenName, familyName, dates[0] ?? "", group] };
  });
  return { headers: LIST_HEADERS, rows, issues };
}

/**
 * `records` are the lines of the text, already cut into cells when they came
 * from a spreadsheet. `defaultGroup` is the group chosen for the whole list.
 */
export function readPastedAthletes(
  records: PastedRow[],
  options: { fromTable: boolean; defaultGroup: string | null }
): PastedTable {
  const first = records[0]?.cells ?? [];
  const titles = first.map(tidy);
  const hasTitles =
    deriveImportMapping(titles).givenName !== null ||
    titles.some((title) => FULL_NAME_HEADERS.has(normalizeHeader(title)));
  if (hasTitles) return titledTable(records);
  return untitledList(records, options.fromTable, options.defaultGroup);
}

/** Text ready to be cut into lines: no invisible marks, emoji, chat stamps or bullets. */
export function cleanPastedText(text: string): string {
  return withoutChatNoise(text)
    .split(/\r\n|\r|\n/u)
    .map((line) => line.replace(CHAT_PREFIX, "").replace(LIST_MARK, ""))
    .join("\n");
}
