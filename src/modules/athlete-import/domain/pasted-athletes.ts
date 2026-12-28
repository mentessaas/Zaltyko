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
/** Titles a pasted table uses for the group. Files keep only «Grupo». */
const GROUP_HEADERS = new Set(["nivel", "clase", "categoria"]);
const FULL_NAME_HEADERS = new Set([
  "nombre y apellidos",
  "nombre completo",
  "apellidos y nombre",
  "gimnasta",
  "gimnastas",
  "alumna",
  "alumno",
  "alumnas",
  "alumnos",
  "nina",
  "ninas",
  "nombre de la alumna",
  "nombre del alumno",
]);

/** «[12/9/26, 17:32] Marta: » or «12/9/26, 17:32 - Marta: », as WhatsApp copies messages. */
const CHAT_PREFIX =
  /^\[?\d{1,2}[/.]\d{1,2}[/.]\d{2,4},?\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s?[ap]\.?\s?m\.?)?\]?\s*(?:[-–]\s*)?[^:]{1,60}:\s*/iu;
/** «1. », «2) », «- », «• ». */
const LIST_MARK = /^\s*(?:\d{1,3}\s*[.)\-ºª]+\s*|[-–—•*·]\s*)+/u;
const EMAIL = /[^\s,;<>()]+@[^\s,;<>()]+/gu;
const DATE = /(?<!\d)(?:\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|\d{4}-\d{1,2}-\d{1,2})(?!\d)/gu;
const PHONE = /\+?\d[\d\s.-]{6,}\d/gu;
/** What a group is usually called; decides whether a second column is one. */
const GROUP_WORD =
  "(?:grupo|nivel|base|r[ií]tmica|art[ií]stica|acrob[aá]tica|trampol[ií]n|minis?|peques?|mayores|benjam[ií]n(?:es)?|alev[ií]n(?:es)?|infantil(?:es)?|cadetes?|j[uú]nior|juvenil(?:es)?|s[eé]nior|absoluta?|iniciaci[oó]n|escuela|tecnificaci[oó]n|competici[oó]n|conjunto|prebenjam[ií]n|premini|preequipo|masculin[oa]|femenin[oa]|adultos?|adultas?|beb[eé]s?)";
const GROUP_WORDS = new RegExp(`\\d|(?<!\\p{L})${GROUP_WORD}(?!\\p{L})`, "iu");
/** «Nivel 1», «Peques» or «Grupo azul» alone on a line. Not «Benjamín López». */
const GROUP_LINE = new RegExp(`^(?:${GROUP_WORD}(?:\\s+\\p{L}{0,2}\\d+\\p{L}?)?|grupo\\s.+)$`, "iu");
/** Longer than this, a line ending in «:» is a sentence, not a group. */
const MAX_HEADING_WORDS = 4;
/** A year of birth on its own says neither day nor month. */
const YEAR = /(?:19|20)\d{2}/u;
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
export function withoutChatNoise(text: string): string {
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

/**
 * Table with titles. A pasted table often has the whole name in one column
 * and a phone with nobody's name; both are settled here.
 */
function titledTable(records: PastedRow[]): PastedTable {
  const [header, ...rows] = records;
  const titles = header!.cells.map(tidy);
  const issues = new Map<number, ImportIssue[]>();
  const mapping = deriveImportMapping(titles);
  const note = (row: number, found: ImportIssue) => issues.set(row, [...(issues.get(row) ?? []), found]);

  const fullName =
    mapping.familyName === null
      ? (mapping.givenName ?? titles.findIndex((title) => FULL_NAME_HEADERS.has(normalizeHeader(title))))
      : -1;
  const surnamesFirst = fullName >= 0 && normalizeHeader(titles[fullName]!) === "apellidos y nombre";
  const groupColumn = mapping.group ?? titles.findIndex((title) => GROUP_HEADERS.has(normalizeHeader(title)));
  // Without the adult's name there is nobody to give the contact to.
  const orphanContacts =
    mapping.guardianGivenName === null
      ? [mapping.guardianEmail, mapping.guardianPhone].filter((column) => column !== null)
      : [];

  const columns = titles.flatMap((title, column) => {
    if (orphanContacts.includes(column)) return [];
    if (column === fullName) return [{ title: "Nombre", column }, { title: "Apellidos", column }];
    return [{ title: column === groupColumn ? "Grupo" : title, column }];
  });
  return {
    headers: columns.map((item) => item.title),
    rows: rows.map(({ row, cells }) => {
      const found: ImportIssue[] = [];
      const name = fullName >= 0 ? splitWithNotice(tidy(cells[fullName] ?? ""), surnamesFirst, found) : null;
      const contacts = orphanContacts.map((column) => tidy(cells[column] ?? "")).filter(Boolean);
      if (contacts.length > 0) found.push(contactNotice(contacts));
      for (const item of found) note(row, item);
      return {
        row,
        cells: columns.map(({ title, column }) => {
          if (name && column === fullName) return title === "Nombre" ? name.givenName : name.familyName;
          return tidy(cells[column] ?? "");
        }),
      };
    }),
    issues,
  };
}

const contactNotice = (contacts: readonly string[]) =>
  warning(
    "CONTACT_NOT_IMPORTED",
    `No se guarda ${contacts.map((value) => `«${value}»`).join(", ")}: falta de quién es. Añade en tu lista una columna «Madre o padre» con su nombre.`
  );
const textNotice = (texts: readonly string[]) =>
  warning("TEXT_NOT_IMPORTED", `No se importa ${texts.map((value) => `«${value}»`).join(", ")}.`);

type ListLine = {
  row: number;
  contacts: string[];
  dates: string[];
  years: string[];
  pieces: string[];
  /** Written in brackets, so it is not part of the name. */
  bracketed: string | null;
  comma: boolean;
  heading: string | null;
  /** A sentence above this line that was not read. */
  skipped: string | null;
};

/** Pulls out what is recognised by its shape and leaves the words. */
function readLine(record: PastedRow, fromTable: boolean): Omit<ListLine, "heading" | "skipped"> {
  const contacts: string[] = [];
  const dates: string[] = [];
  const years: string[] = [];
  const take = (pattern: RegExp, into: string[]) => (text: string) =>
    text.replace(pattern, (match) => {
      into.push(tidy(match));
      return " ";
    });
  let bracketed: string | null = null;
  const cells = record.cells
    .map((text, index) => (index === 0 ? text.replace(LIST_MARK, "") : text))
    .map(take(EMAIL, contacts))
    .map(take(DATE, dates))
    .map(take(PHONE, contacts))
    .map((text) =>
      text.replace(/\(([^()]*)\)\s*$/u, (_match, inside: string) => {
        if (tidy(inside)) bracketed = tidy(inside);
        return " ";
      })
    );
  const pieces = cells
    .flatMap((text) => (fromTable ? [text] : text.split(/[,;|()]|:\s|\s[-–—/]\s/u)))
    .map((text) => tidy(text.replace(/^[\s.:–—-]+|[\s.–—-]+$/gu, "")))
    .filter((text, index) => text && !(index === 0 && /^\d{1,3}$/u.test(text)))
    .flatMap((text, index) => {
      // «Lucía Pérez 2016», or the year in its own column.
      const year = new RegExp(index === 0 ? `(?:^|\\s)(${YEAR.source})$` : `^(${YEAR.source})$`, "u").exec(text);
      if (!year) return [text];
      years.push(year[1]!);
      const rest = tidy(text.slice(0, year.index));
      return rest ? [rest] : [];
    });
  return {
    row: record.row,
    contacts,
    dates,
    years,
    pieces,
    bracketed,
    comma: !fromTable && /^[^,;|()]*,/u.test(cells[0] ?? ""),
  };
}

const most = (lines: readonly ListLine[], test: (line: ListLine) => boolean) =>
  lines.filter(test).length * 2 > lines.length;

/**
 * Whether the second piece of these lines is part of the name, and in which
 * order. Decided for all of them together: one line alone cannot tell
 * «García López, Ana» from «Ana López, Cometas».
 */
function readSecondPiece(
  lines: readonly ListLine[],
  known: ReadonlySet<string>,
  groupChosen: boolean
): "group" | "given-family" | "family-given" {
  if (lines.length === 0) return "group";
  const values = lines.map((line) => line.pieces[1]!);
  const groups = values.filter((value) => known.has(nameKey(value)) || GROUP_WORDS.test(value)).length;
  if (groups * 4 >= values.length) return "group";
  // Surnames and first names hardly repeat down a list; groups do.
  const isName =
    values.length >= 3
      ? new Set(values.map(nameKey)).size / values.length > 0.7
      : groupChosen || most(lines, (line) => nameWords(line.pieces[0]!).length === 1);
  if (!isName) return "group";
  const longFirst = most(lines, (line) => nameWords(line.pieces[0]!).length > 1);
  const longSecond = most(lines, (line) => nameWords(line.pieces[1]!).length > 1);
  // Two surnames and one first name is the usual shape in Spain. With no
  // difference, a comma means «surname, name» and a column «name | surname».
  const familyFirst = longFirst !== longSecond ? longFirst : most(lines, (line) => line.comma);
  return familyFirst ? "family-given" : "given-family";
}

/** One gymnast per row, no titles: each piece is recognised by what it looks like. */
function untitledList(records: PastedRow[], options: PastedOptions): PastedTable {
  const issues = new Map<number, ImportIssue[]>();
  const known = new Set([...options.groupNames, ...(options.chosenGroup ? [options.chosenGroup] : [])].map(nameKey));
  const lines: ListLine[] = [];
  let heading: string | null = null;
  let skipped: string | null = null;
  for (const record of records) {
    const filled = record.cells.map(tidy).filter(Boolean);
    const alone = filled.length === 1 ? tidy(filled[0]!.replace(/:$/u, "")) : "";
    // «Peques:», «Nivel 1» or the name of a group: it is the group of the lines under it.
    if (alone && (alone !== filled[0] || GROUP_LINE.test(alone) || known.has(nameKey(alone)))) {
      const isGroup = alone.split(" ").length <= MAX_HEADING_WORDS;
      heading = isGroup ? alone : null;
      skipped = isGroup ? null : alone;
      continue;
    }
    lines.push({ ...readLine(record, options.fromTable), heading, skipped });
    skipped = null;
  }

  const chosen = options.chosenGroup !== null;
  const two = readSecondPiece(lines.filter((line) => line.pieces.length === 2 && !line.bracketed), known, chosen);
  const more = readSecondPiece(lines.filter((line) => line.pieces.length > 2 || (line.pieces.length === 2 && line.bracketed)), known, chosen);

  let announced: string | null = null;
  const rows = lines.map((line) => {
    const found: ImportIssue[] = [];
    const { pieces, bracketed } = line;
    const order = pieces.length < 2 ? "group" : pieces.length === 2 && !bracketed ? two : more;
    let name = { givenName: "", familyName: "" };
    let rest: string[];
    if (order === "group") {
      name = splitWithNotice(pieces[0] ?? "", false, found);
      rest = pieces.slice(1);
    } else {
      const [first, second] = pieces as [string, string];
      name = splitWithNotice(order === "family-given" ? `${first}, ${second}` : `${second}, ${first}`, false, found);
      rest = pieces.slice(2);
    }
    if (bracketed) rest.unshift(bracketed);

    const [ownGroup, ...unread] = rest;
    if (line.skipped) unread.push(line.skipped);
    let group = ownGroup ?? "";
    if (!group && line.heading) {
      if (!chosen) group = line.heading;
      else if (nameKey(line.heading) !== nameKey(options.chosenGroup!) && announced !== line.heading) {
        // The chosen group wins; said once, on the first gymnast under it.
        announced = line.heading;
        unread.push(line.heading);
      }
    }
    if (line.contacts.length > 0) found.push(contactNotice(line.contacts));
    unread.push(...line.dates.slice(1));
    if (unread.length > 0) found.push(textNotice(unread));
    if (line.years.length > 0 && line.dates.length === 0) {
      found.push(warning("BIRTH_YEAR_ONLY", `De «${line.years[0]}» faltan el día y el mes: no se guarda.`, "dateOfBirth"));
    }
    if (found.length > 0) issues.set(line.row, found);
    return { row: line.row, cells: [name.givenName, name.familyName, line.dates[0] ?? "", group] };
  });
  return { headers: LIST_HEADERS, rows, issues };
}

export type PastedOptions = {
  fromTable: boolean;
  /** Group chosen for the whole list. */
  chosenGroup: string | null;
  /** Groups the academy already has: the surest sign that a word is one. */
  groupNames: readonly string[];
};

/** Whether the first line holds titles instead of a gymnast. */
export function hasTitles(cells: readonly string[]): boolean {
  const titles = cells.map(tidy);
  return (
    deriveImportMapping(titles).givenName !== null ||
    titles.some((title) => FULL_NAME_HEADERS.has(normalizeHeader(title)))
  );
}

/**
 * `records` are the lines of the text, already cut into cells when they came
 * from a spreadsheet.
 */
export function readPastedAthletes(records: PastedRow[], options: PastedOptions): PastedTable {
  const first = records[0];
  if (!first || !hasTitles(first.cells)) return untitledList(records, options);
  // «Gimnastas» alone on top of a list names no columns; «Apellidos y nombre»
  // does say in which order the names come.
  const filled = first.cells.map(tidy).filter(Boolean);
  if (filled.length === 1 && normalizeHeader(filled[0]!) !== "apellidos y nombre") {
    return untitledList(records.slice(1), options);
  }
  return titledTable(records);
}

/** Lines without chat stamps or bullets. */
export function cleanPastedText(text: string): string {
  return text
    .split(/\r\n|\r|\n/u)
    .map((line) =>
      line
        .replace(CHAT_PREFIX, "")
        // «*Peques*», bold in WhatsApp, is a title too.
        .replace(/^\s*\*([^*]+)\*:?\s*$/u, "$1:")
        .replace(LIST_MARK, "")
    )
    .join("\n");
}
