/**
 * What is taken out of a text before it leaves for the provider, and put back
 * afterwards. Pure and deterministic: a phone never depends on a prompt.
 *
 * It recognises shapes, not meanings. Names stay (reading them is the job of
 * the list) and so does anything written in a way nobody expected: that is why
 * the academy accepts first and the screen says what not to write.
 *
 * Every repetition here has a limit, and none can be read in two ways: whoever
 * signs up can paste 12,000 letters chosen to hang a pattern
 * (tests/assistant-domain.test.ts measures it).
 */

/** Characters nobody sees: they hide orders in a text, or turn a link around. */
export const withoutInvisible = (value: string): string =>
  value.replace(/[\p{Cf}\u115F\u1160\u3164\uFFA0]|[\u{E0000}-\u{E007F}]/gu, "");

/** One way of writing digits, spaces and dashes, so «６１２–３４５» is a phone too. Letters stay as they are: «Mª» is not «Ma». */
export function plainText(value: string): string {
  return withoutInvisible(value)
    .normalize("NFC")
    .replace(/[\uFF01-\uFF5E]/gu, (wide) => String.fromCharCode(wide.charCodeAt(0) - 0xfee0))
    .replace(/\p{Nd}/gu, (digit) => asciiDigit(digit.normalize("NFKC")))
    .replace(/[\p{Pd}\u2212]/gu, "-")
    .replace(/[^\S\t\r\n]/gu, " ");
}
/** The ten digits of every script are together and in order. */
function asciiDigit(digit: string): string {
  if (/^[0-9]$/u.test(digit)) return digit;
  const code = digit.codePointAt(0)!;
  let zero = code;
  while (code - zero < 9 && /\p{Nd}/u.test(String.fromCodePoint(zero - 1))) zero -= 1;
  return String((code - zero) % 10);
}

export const fold = (value: string): string => value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("es");

const EMAIL = /[^\s,;:<>()[\]@]{1,64}@[^\s,;<>()[\]@]{1,190}/gu;
/** «Base 2 612345678»: the 2 is of the group, so a number does not begin there. */
const NOT_A_GROUP = "(?!\\d{1,2} (?:\\d[ ./-]{0,3}){8,9}\\d(?!\\d))";
/** Cards and accounts. A telephone has at most fifteen digits. */
const LONG_NUMBER = new RegExp(`(?:\\b[A-Z]{2})?${NOT_A_GROUP}\\d(?:[ .-]?\\d){15,33}`, "giu");
const IBAN = /\b[A-Z]{2}\d{2}(?=[A-Z0-9]{0,29}\d)[A-Z0-9]{11,30}\b/giu;
/** DNI, NIE, passports, and the Mexican RFC and CURP, which hold the birth date. */
const ID_CARD =
  /\b(?:[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3,8}|[XYZ][ -]{0,3}\d{7}[ -]{0,3}[A-Z]|\d{1,2}(?:\.?\d{3}){2}[ -]?[A-Z]|[A-Z]{1,3}\d{6,9}[A-Z]?)\b/giu;
const MONTH =
  "(?:ene(?:ro)?|feb(?:rero)?|mar(?:zo)?|abr(?:il)?|may(?:o)?|jun(?:io)?|jul(?:io)?|ago(?:sto)?|sep(?:t(?:iembre)?)?|set(?:iembre)?|oct(?:ubre)?|nov(?:iembre)?|dic(?:iembre)?)";
/** Not «mar 17:30», «17 h» nor «10-11-12 años». */
const YEAR = "(?:\\d{4}|\\d{2}(?!:\\d| ?h(?!\\p{L})| ?años))(?!\\d)(?![/.-]\\d)";
const FULL_DATE = new RegExp(
  [
    `(?<!\\d)\\d{1,2} ?[/.-] ?\\d{1,2} ?[/.-] ?${YEAR}`,
    `(?<!\\d)\\d{4} ?[/.-] ?\\d{1,2} ?[/.-] ?\\d{1,2}(?!\\d)`,
    `(?<!\\d)\\d{1,2} \\d{1,2} (?:19|20)\\d{2}(?!\\d)`,
    `(?<!\\d ?)(?:0[1-9]|[12]\\d|3[01]) (?:0[1-9]|1[0-2]) \\d{2}(?! ?\\d| ?años|:)`,
    `(?<!\\d)\\d{1,2}(?:º|ª|er|ro)?[ /.-]{0,3}(?:de )?${MONTH}\\.?,?[ (/.-]{0,3}(?:del? (?:año )?)?${YEAR}`,
    `(?<!\\p{L})${MONTH}\\.? \\d{1,2}(?:,|, | | de | del )(?:19|20)\\d{2}(?!\\d)`,
  ].join("|"),
  "giu"
);
/** «Nivel 4 2026/2027». */
const SEASON = /^(?:\d{1,2} )?20\d{2} ?[/-] ?(?:20)?\d{2}$/u;
const PHONE = new RegExp(`\\+?\\(?${NOT_A_GROUP}\\d(?:[ ()./-]{0,3}\\d){7,14}(?!\\d)`, "gu");
/**
 * A kind of street and a number. Calle, Plaza, Camino or Ronda are also names
 * of people, so those only count at the beginning of a piece of the line that is
 * not the first, where her name is.
 */
const NUMBER = "(?:,? ?(?:n\\.?[ºo]?\\.? ?)?\\d{1,4}(?!\\d)|,? s/n)[^\\t\\n;|,{]{0,20}(?:, ?\\d[^\\t\\n;|,{]{0,40}){0,3}";
const ADDRESS = new RegExp(
  [
    `(?<!\\p{L})(?:c/|avda\\.?|avenida|carrer(?= )|ctra\\.?|carretera|pza\\.?|urb\\.) ?[\\p{L}\\d][^\\t\\n;|,{]{0,60}?${NUMBER}`,
    `(?:(?<=[\\t;|,(] {0,3}|\\S - )|(?<= en (?:la |el )?))(?:c\\.|calle|plaza|paseo|camino|ronda|rambla|traves[ií]a|pasaje|glorieta|urbanizaci[oó]n|colonia|col\\.) ?[\\p{L}\\d][^\\t\\n;|,{]{0,60}?${NUMBER}`,
  ].join("|"),
  "giu"
);
const STREET = "(?:calle|plaza|paseo|camino|ronda|rambla|traves[ií]a|pasaje|glorieta|urbanizaci[oó]n)";
/** «Ana García calle Mayor 5»: who writes names with a capital and this without means a street. */
const STREET_IN_LOWER_CASE = new RegExp(`(?<!\\p{L})${STREET} [\\p{L}\\d][^\\t\\n;|,{]{0,60}?${NUMBER}`, "gu");
/** «Calle Mayor 5, 2B» alone on its line. With a group in it, it is somebody called Calle. */
const STREET_ALONE = new RegExp(`^c(?:alle|\\.) (?!.{0,80}(?:base|nivel|grupo|mini|años))[\\p{L}\\d][^\\t;|,{]{0,60}?${NUMBER}$`, "iu");
const hideAddresses = (text: string, put: (value: string) => string) =>
  text
    .replace(ADDRESS, put)
    .split("\n")
    .map((line) => (/\p{Lu}/u.test(line.replace(MARK, "")) ? line.replace(STREET_ALONE, put).replace(STREET_IN_LOWER_CASE, put) : line))
    .join("\n");

/**
 * Special category data (GDPR art. 9) and what is never said about a gymnast's
 * body. Surnames such as Delgado or Dolores, and «reparte el peso en las
 * manos», are not health.
 */
const HEALTH_WORDS = [
  "al[eé]rgi\\p{L}{1,4}|intoleran(?:cia|te)s?|cel[ií]ac[oa]s?|asma|asm[aá]tic[oa]s?|diab[eé]t\\p{L}{1,4}|epil[eé]p\\p{L}{1,4}|convulsi\\p{L}{1,5}",
  "lesi[oó]n\\p{L}{0,5}|esguinces?|fractur\\p{L}{1,5}|escayol\\p{L}{1,4}|vendaj\\p{L}{1,2}|vendad[oa]|muletas?|tendinitis|lumbalgia|escoliosis|contractura|torcedura",
  "(?:brazo|pierna|muñeca|tobillo|dedo|pie|hueso|codo|clav[ií]cula|costilla|rodilla|mano)s? (?:rot|part|fastidiad|tocad|inflamad)[ií]?d?[oa]s?",
  "(?:se|le|la|lo) (?:han? )?(?:rot|romp|torc|part)\\p{L}{1,4} (?:el|la|un|una) (?:brazo|pierna|muñeca|tobillo|dedo|pie|codo|clav[ií]cula|costilla|rodilla|mano)",
  "cirug[ií]a|operad[oa]s?|(?:la|lo|le) (?:han )?oper\\p{L}{2,5}|medicaci[oó]n|medicamentos?|m[eé]dic[oa]s?|hospital\\p{L}{0,8}|urgencias|antibi[oó]tic\\p{L}{1,2}",
  "enferm\\p{L}{1,6}|fiebre|gripe|covid|v[oó]mit\\p{L}{1,4}|maread[oa]|mareos?|diagn[oó]stic\\p{L}{1,4}|tdah|hiperactiv\\p{L}{1,5}|autis(?:mo|ta)|asperger|s[ií]ndrome|discapacidad",
  "ansiedad|depresi\\p{L}{1,3}|anor[eé]xi\\p{L}{1,3}|bul[ií]mi\\p{L}{1,3}|embaraz\\p{L}{1,3}|psic[oó]log\\p{L}{1,3}|psiquiatr\\p{L}{1,2}|terapia|fisio(?:terap\\p{L}{1,4})?",
  "dolor|dolorid[oa]|le duelen?|menstruaci[oó]n|la regla|sobrepeso|(?:baj|sub|perd|pierd|gan|control)\\p{L}{1,4} (?:de |el |su )?peso|pesa \\d{1,3}|\\d{1,3} ?(?:kilos?|kg)",
  "adelgaz\\p{L}{1,4}|engord\\p{L}{1,4}|gordit[oa]|(?:est[aá]|muy|más|algo|poco) (?:gord|flac|delgad)[oa]|dieta",
].join("|");
const HEALTH = new RegExp(`(?<!\\p{L})(?:${HEALTH_WORDS})(?!\\p{L})`, "giu");
export const mentionsHealth = (text: string): boolean => plainText(text).search(HEALTH) >= 0;

/**
 * In a list, a comment that speaks of health goes whole: «, asma», «(alergia al
 * látex)». A piece with a capital letter has a name, so only the words go. Asma,
 * with a capital, is a girl.
 */
export function withoutHealth(text: string): string {
  return text
    .split("\n")
    .map((line) => {
      const [first = "", ...rest] = line.split(/(?=[,;\t(|]| - )/u);
      const start = first.search(/\p{L}/u);
      const words = (piece: string, from: number) =>
        piece.replace(HEALTH, (word, ...groups) => (word === "Asma" || Number(groups.at(-2)) <= from ? word : " "));
      const isComment = (piece: string) => piece.search(HEALTH) >= 0 && /^[^\p{L}]{0,5}\p{Ll}/u.test(piece);
      return [words(first, start), ...rest.filter((piece) => !isComment(piece)).map((piece) => words(piece, -1))].join("");
    })
    .join("\n");
}

export type Masked = {
  text: string;
  /** Puts back what each mark stood for. A mark that was never given stays as it is. */
  restore: (text: string) => string;
  /** Marks handed out, as they appear in the text. */
  marks: ReadonlySet<string>;
};

const MARK = /\{\{([A-Z]{1,10}\d{0,5})\}\}/gu;
export const marksIn = (text: string): string[] => [...text.matchAll(MARK)].map((match) => match[0]);

/** Contacts and identity numbers become marks. Also full dates and addresses where they are of a child, not of an event. */
export function mask(source: string, options: { dates: boolean; addresses: boolean }): Masked {
  const kept = new Map<string, string>();
  const put = (letters: string) => (value: string) => {
    const mark = `{{${letters}${kept.size + 1}}}`;
    kept.set(mark, value.trim());
    return `${value.startsWith(" ") ? " " : ""}${mark}${value.endsWith(" ") ? " " : ""}`;
  };
  // Marks and tags are ours: nobody types one to read what it hides or to close the block of her text.
  let text = plainText(source).replace(/[{}<>]/gu, " ");
  text = text.replace(EMAIL, put("DATO")).replace(IBAN, put("DATO"));
  // Before the numbers: «12/03/2015» has eight digits too. The day of an event stays.
  if (options.dates) text = text.replace(FULL_DATE, put("FECHA"));
  text = text.replace(LONG_NUMBER, put("DATO")).replace(ID_CARD, put("DATO"));
  if (options.addresses) text = hideAddresses(text, put("DATO"));
  text = text.replace(PHONE, (value) => (value.trim().replace(FULL_DATE, "") === "" || SEASON.test(value.trim()) ? value : put("DATO")(value)));
  return {
    text,
    marks: new Set(kept.keys()),
    restore: (value) => value.replace(MARK, (mark) => kept.get(mark) ?? mark),
  };
}

const PARTICLES = new Set(["de", "del", "la", "las", "el", "los", "y", "da", "do", "dos", "di", "van", "von"]);
const parts = (name: string) => (plainText(name).match(/[\p{L}\p{M}]+/gu) ?? []).map(fold).filter((part) => part.length > 1 && !PARTICLES.has(part));

/**
 * The gymnast's own name becomes a mark. Her first name always; the rest with a
 * capital or right after it («alma ruiz ya saca…»), because «la rueda se le va»
 * is not Alma Rueda.
 */
export function maskName(text: string, name: string, mark: string): string {
  const [given, ...others] = parts(name);
  if (!given) return text;
  const rest = new Set(others);
  /** Where what is still her name ends. «De la» keeps it open; «y la rueda» does not. */
  let open = -1;
  let before = "";
  const marked = text.replace(/\{\{[^}]{1,20}\}\}|[\p{L}\p{M}]+/gu, (word, at: number) => {
    const plain = fold(word);
    const follows = open >= 0 && at - open === 1 && /[ -]/u.test(text[open]!);
    const hers = plain === given || (rest.has(plain) && (follows || /^\p{Lu}/u.test(word.normalize("NFC"))));
    const joins = /^(?:del?|da|dos?|di|van|von)$/u.test(plain) || (before === "de" && /^(?:la|las|los|el)$/u.test(plain));
    open = hers || (follows && joins) ? at + word.length : -1;
    before = plain;
    return hers ? mark : word;
  });
  // «Alma Ruiz de la Fuente» is one person, also when only her first name has a capital.
  const pieces = marked.split(mark);
  return pieces.reduce((said, piece, index) => {
    if (index === 0) return piece;
    const between = pieces[index - 1]!;
    return index > 1 && /^[ -](?:(?:del?|da|dos?|di|van|von) (?:(?:la|las|los|el) )?)?$/iu.test(between) ? said.slice(0, said.length - between.length) + piece : said + mark + piece;
  }, "");
}

/** The whole name of the club, however it is typed. */
export function maskPhrase(text: string, phrase: string, mark: string): string {
  const words = plainText(phrase).match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  if (words.join("").length < 4) return text;
  const pattern = words.map(fold).join("[^\\p{L}\\p{N}]{1,3}");
  // Compared without accents, and with the same length so the places are the same.
  const plain = [...text].map((letter) => fold(letter)[0] ?? " ");
  const letters = [...text];
  let said = "";
  let from = 0;
  for (const match of plain.join("").matchAll(new RegExp(`(?<![\\p{L}\\p{N}])${pattern}(?![\\p{L}\\p{N}])`, "gu"))) {
    // Every place of `plain` is one letter of the basic plane, so the index of the match is the index of the letter.
    said += letters.slice(from, match.index).join("") + mark;
    from = match.index + match[0].length;
  }
  return said + letters.slice(from).join("");
}

const LINK = /(?:https?:\/\/|www\.)[^\s]{1,300}|(?<![\p{L}\p{N}-])[\p{L}\p{N}-]{1,63}(?:\.[\p{L}\p{N}-]{1,63}){0,4}\.\p{L}{2,24}(?:[/?#][^\s]{0,300})?/giu;
const links = (text: string) =>
  [...text.normalize("NFKC").replace(/\u3002/gu, ".").toLowerCase().matchAll(LINK)].map((match) => match[0].replace(/^https?:\/\//u, "").replace(/^www\./u, "").replace(/[.,;:!?)/]+$/u, ""));

/**
 * A link, a phone, an e-mail or an account number the person did not write is
 * not proposed to her: `source` is what was sent, where hers are marks. A link
 * is compared whole, so «sol.es» is not «clubsol.es».
 */
export function bringsContacts(output: string, source: string): boolean {
  const said = withoutInvisible(output);
  const known = new Set(links(source));
  return links(said).some((link) => !known.has(link)) || mask(said.normalize("NFKC").replace(MARK, " "), { dates: false, addresses: false }).marks.size > 0;
}
