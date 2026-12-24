/**
 * What is taken out of a text before it leaves for the provider, and put back
 * afterwards. Pure and deterministic: a phone never depends on a prompt.
 *
 * It recognises shapes, not meanings. Names stay (reading them is the job of
 * the list) and so does anything written in a way nobody expected: that is why
 * the academy accepts first and the screen says what not to write.
 */

const EMAIL = /[^\s,;<>()[\]]+@[^\s,;<>()[\]]+/gu;
const IBAN = /\b[A-Z]{2}\d{2}(?:[\s-]?[A-Z0-9]{4}){3,7}(?:[\s-]?[A-Z0-9]{1,3})?\b/gu;
const ID_CARD = /\b(?:[XYZ][\s-]?\d{7}|\d{1,2}(?:\.?\d{3}){2})[\s-]?[A-Z]\b/giu;
/** Mexico: CURP holds name, birth date and sex. */
const CURP = /\b[A-Z]{4}\d{6}[HMX][A-Z]{5}[A-Z0-9]\d\b/giu;
const MONTH =
  "(?:ene(?:ro)?|feb(?:rero)?|mar(?:zo)?|abr(?:il)?|may(?:o)?|jun(?:io)?|jul(?:io)?|ago(?:sto)?|sep(?:t(?:iembre)?)?|set(?:iembre)?|oct(?:ubre)?|nov(?:iembre)?|dic(?:iembre)?)";
const FULL_DATE = new RegExp(
  [
    String.raw`(?<!\d)\d{1,2}\s?[/.\-]\s?\d{1,2}\s?[/.\-]\s?(?:\d{4}|\d{2})(?!\d)`,
    String.raw`(?<!\d)\d{4}[/.\-]\d{1,2}[/.\-]\d{1,2}(?!\d)`,
    String.raw`(?<!\d)\d{1,2}[\s/.\-]*(?:de\s+)?${MONTH}\.?[\s/.\-]*(?:del?\s+)?(?:\d{4}|\d{2})(?!\d)`,
  ].join("|"),
  "giu"
);
const PHONE = /(?<![\d{])\+?\(?\d(?:[\s().-]{0,2}\d){7,14}(?!\d)/gu;
/** From the kind of street up to the next comma, and past it while a number follows: «C/ Mayor, 5, 29600 Marbella». */
const ADDRESS =
  /(?<!\p{L})(?:c\/|calle|avda\.?|avenida|av\.|plaza|pza\.?|paseo|p\.º|camino|carretera|ctra\.?|urb\.?|urbanizaci[oó]n|colonia|col\.)\s*\p{L}[^\t\n;|,]*(?:,\s*(?:n\.?º?\s*)?\d[^\t\n;|,]*)*/giu;

/**
 * Special category data (GDPR art. 9) and what is never said about a gymnast's
 * body. Surnames such as Delgado or Dolores, and «reparte el peso en las
 * manos», are not health.
 */
const HEALTH_WORDS =
  "al[eé]rgi\\p{L}*|intoleran(?:cia|te)\\p{L}*|cel[ií]ac[oa]s?|asma|asm[aá]tic[oa]|diab[eé]t\\p{L}*|epil[eé]p\\p{L}*|lesi[oó]n|lesiones|lesionad[oa]|esguinces?|fractur\\p{L}*|escayol\\p{L}*|tendinitis|lumbalgia|escoliosis|cirug[ií]a|operad[oa]|medicaci[oó]n|medicamentos?|m[eé]dic[oa]s?|enferm\\p{L}*|diagn[oó]stic\\p{L}*|tdah|autis(?:mo|ta)|asperger|discapacidad|ansiedad|depresi\\p{L}*|anor[eé]xi\\p{L}*|bul[ií]mi\\p{L}*|embaraz\\p{L}*|psic[oó]log\\p{L}*|terapia|fisio(?:terap\\p{L}*)?|dolor|dolorid[oa]|le\\s+duelen?|menstruaci[oó]n|la\\s+regla|sobrepeso|(?:baj|sub|perd|pierd|gan|control)\\p{L}*\\s+(?:de\\s+|el\\s+|su\\s+)?peso|pesa\\s+\\d+|\\d+\\s*(?:kilos?|kg)|adelgaz\\p{L}*|engord\\p{L}*|gordit[oa]|dieta";
const HEALTH = new RegExp(`(?<!\\p{L})(?:${HEALTH_WORDS})(?!\\p{L})`, "iu");
/** The same, with the piece of a line it is in: «, asma», «(alergia al látex)». Never the first piece, which is the name. */
const HEALTH_PIECE = new RegExp(`[,;\\t(|–-][^,;\\t()|\\n]*(?<!\\p{L})(?:${HEALTH_WORDS})(?!\\p{L})[^,;\\t()|\\n]*\\)?`, "giu");

export const mentionsHealth = (text: string): boolean => HEALTH.test(text);
export const withoutHealth = (text: string): string => text.replace(HEALTH_PIECE, "");

const SECRETS = [EMAIL, IBAN, CURP, ID_CARD] as const;

export type Masked = {
  text: string;
  /** Puts back what each mark stood for. A mark that was never given stays as it is. */
  restore: (text: string) => string;
  /** Marks handed out, as they appear in the text. */
  marks: ReadonlySet<string>;
};

const MARK = /\{\{([A-Z]+\d+)\}\}/gu;
export const marksIn = (text: string): string[] => [...text.matchAll(MARK)].map((match) => match[0]);

/** Contacts and identity numbers become marks. Also full dates and addresses where they are of a child, not of an event. */
export function mask(source: string, options: { dates: boolean; addresses: boolean }): Masked {
  const kept = new Map<string, string>();
  const put = (letter: string) => (value: string) => {
    const mark = `{{${letter}${kept.size + 1}}}`;
    kept.set(mark, value.trim());
    return `${/^\s/u.test(value) ? " " : ""}${mark}${/\s$/u.test(value) ? " " : ""}`;
  };
  // Marks and tags are ours: nobody types one to read what it hides or to close the block of her text.
  let text = withoutInvisible(source).replace(/[{}<>]/gu, " ");
  for (const pattern of SECRETS) text = text.replace(pattern, put("DATO"));
  // Before the phones: «12 03 2015» has eight digits too.
  if (options.dates) text = text.replace(FULL_DATE, put("FECHA"));
  text = text.replace(PHONE, put("DATO"));
  if (options.addresses) text = text.replace(ADDRESS, put("DATO"));
  return {
    text,
    marks: new Set(kept.keys()),
    restore: (value) => value.replace(MARK, (mark) => kept.get(mark) ?? mark),
  };
}

/** The gymnast's own name, whole or in part, becomes a mark. Short words (de, la) stay. */
export function maskName(text: string, names: readonly string[], mark: string): string {
  const words = [...new Set(names.flatMap((name) => name.split(/\s+/u)).filter((word) => word.length > 2))].sort(
    (left, right) => right.length - left.length
  );
  if (words.length === 0) return text;
  const pattern = words.map((word) => foldable(word)).join("|");
  return text
    .replace(new RegExp(`(?<!\\p{L})(?:${pattern})(?!\\p{L})`, "giu"), mark)
    .replace(new RegExp(`${escape(mark)}(?:\\s+(?:de|del|la|las|los|y)?\\s*${escape(mark)})+`, "gu"), mark);
}

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
const SAME: Readonly<Record<string, string>> = {
  a: "[aáàäâã]", e: "[eéèëê]", i: "[iíìïî]", o: "[oóòöôõ]", u: "[uúùüû]", n: "[nñ]", c: "[cç]",
};
/** «Lucia» also finds «Lucía», as people type. */
function foldable(word: string): string {
  return [...fold(word)].map((letter) => SAME[letter] ?? escape(letter)).join("");
}

export const fold = (value: string): string => value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("es");

/** Characters nobody sees: they hide orders in a text, or turn a link around. */
export const withoutInvisible = (value: string): string => value.replace(/[\p{Cf}\u115F\u1160\u3164\uFFA0]|[\u{E0000}-\u{E007F}]/gu, "");

const LINK = /(?:https?:\/\/|www\.)[^\s]+|\b[a-z0-9-]+\.(?:com|es|net|org|io|app|mx|info|link|ly)\b[^\s]*/giu;
/**
 * A link, a phone, an e-mail or an account number the person did not write is
 * not proposed to her: `source` is what was sent, where hers are marks.
 */
export function bringsContacts(output: string, source: string): boolean {
  const known = source.toLowerCase();
  return (
    [...output.matchAll(LINK)].some((match) => !known.includes(match[0].toLowerCase().replace(/[.,;:)]+$/u, ""))) ||
    mask(output.replace(MARK, " "), { dates: false, addresses: false }).marks.size > 0
  );
}
