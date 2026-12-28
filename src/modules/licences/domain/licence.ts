/**
 * The federation licences of a club for one year. Pure: the same rules on the screen and in the server.
 * The club asks for them on the website of its federation, and all of them end on 31 December. Here is only who needs one, what is in
 * the way and how much it is. No name of a kind and no price is ever ours: each federation has its own and changes them every year.
 */
export const LICENCE_STATES = ["missing", "requested", "held"] as const;
export type LicenceState = (typeof LICENCE_STATES)[number];
export type LicenceHolder = "athlete" | "coach" | "club";
/** What a federation asks for and the club has to chase. Only whether it is missing: the papers never come in. */
export const PAPERS = ["photo", "identity", "consent", "certificate"] as const;
export type Paper = (typeof PAPERS)[number];

export const KIND_MAX = 40;
export const MAX_KINDS = 8;
/** So many gymnasts in one request; the screen sends the rest in the next one. */
export const LICENCES_AT_ONCE = 30;

export const PAPERS_OF: Readonly<Record<LicenceHolder, readonly Paper[]>> = {
  athlete: ["photo", "identity", "consent"],
  coach: ["photo", "identity", "certificate"],
  club: [],
};
/** On its button, inside a line of the club, and as it is told to her family. */
export const PAPER_WORDS: Readonly<Record<Paper, { label: string; club: string; family: string }>> = {
  photo: { label: "Foto de carnet", club: "la foto", family: "una foto de carnet" },
  identity: { label: "DNI en vigor", club: "el DNI en vigor", family: "su DNI en vigor" },
  consent: { label: "Aceptar el correo", club: "que la familia acepte el correo de la federación", family: "que aceptes el correo que te ha mandado la federación" },
  certificate: { label: "Certificado de delitos sexuales", club: "el certificado de delitos sexuales de este año", family: "" },
};

export interface Licence {
  id: string;
  holder: LicenceHolder;
  athleteId: string | null;
  staffProfileId: string | null;
  /** «El club» for its own. */
  name: string;
  givenName: string;
  groupIds: string[];
  familyId: string | null;
  payer: string | null;
  kind: string | null;
  familyCents: number;
  federationCents: number;
  state: LicenceState;
  lacks: Paper[];
  toldOn: string | null;
  /** What was written down that her family owes, which may not be what the register said; null when nothing was. */
  chargedCents: number | null;
  /** What is still left of it; null when nothing has been written down and it should. */
  owedCents: number | null;
  /** Written down with her sister's in one invoice, through «Cobrar otra cosa»: it cannot be taken back alone. */
  shared: boolean;
  /** In two homes at once: nobody is chosen for them. */
  twoHomes: boolean;
  /** To pay it from here. */
  chargeId: string | null;
}

const names = (all: readonly string[]) => new Intl.ListFormat("es", { type: "conjunction" }).format(all);

/** In December the ones that are asked for are those of the next year. */
export const licenceYear = (today: string): number => Number(today.slice(0, 4)) + (today.slice(5, 7) === "12" ? 1 : 0);
export const isPaid = ({ owedCents }: Pick<Licence, "owedCents">): boolean => owedCents === 0;
/** Nothing is in the way: it can be asked for. */
export const isReady = (one: Pick<Licence, "state" | "lacks" | "owedCents">): boolean => one.state === "missing" && !one.lacks.length && isPaid(one);

/** Why it cannot be asked for yet, in one line. */
export function licenceNote(one: Pick<Licence, "state" | "lacks" | "owedCents" | "payer" | "holder" | "twoHomes">, ended = false): string {
  if (one.state === "held") return ended ? "Valió hasta el 31 de diciembre" : "Vale hasta el 31 de diciembre";
  if (one.state === "requested") return "Pedida a la federación";
  if (isReady(one)) return "Lista para pedir";
  const money = isPaid(one) ? "" : one.owedCents === null ? (one.twoHomes ? "tiene dos familias: no está cobrada" : one.payer ? "sin cobrar" : "falta decir quién paga") : "no ha pagado";
  const papers = one.lacks.length ? `falta ${names(one.lacks.map((paper) => PAPER_WORDS[paper].club))}` : "";
  const all = [papers, money].filter(Boolean).join(papers && money.includes(" ") && one.owedCents === null && !one.payer ? ", y " : " y ");
  return all.charAt(0).toUpperCase() + all.slice(1);
}

export interface LicenceTotals {
  familyCents: number;
  collectedCents: number;
  federationCents: number;
  requestedCents: number;
}
export function licenceTotals(all: readonly Licence[]): LicenceTotals {
  const sum = (of: (one: Licence) => number) => all.reduce((total, one) => total + of(one), 0);
  return {
    familyCents: sum((one) => one.chargedCents ?? one.familyCents),
    collectedCents: sum((one) => (one.chargedCents ?? 0) - (one.chargedCents === null ? 0 : (one.owedCents ?? 0))),
    federationCents: sum((one) => one.federationCents),
    requestedCents: sum((one) => (one.state === "missing" ? 0 : one.federationCents)),
  };
}

/** What each family is told: one message for each, with what is missing for each of its gymnasts. Those in two homes go alone. */
export interface FamilyMessage {
  key: string;
  athleteIds: string[];
  licenceIds: string[];
  payer: string | null;
  title: string;
  body: string;
}
export function familyMessages(year: number, all: readonly Licence[]): FamilyMessage[] {
  const families = new Map<string, Licence[]>();
  for (const one of all)
    if (one.holder === "athlete" && one.state === "missing" && one.lacks.length) families.set(one.familyId ?? one.id, [...(families.get(one.familyId ?? one.id) ?? []), one]);
  return [...families].map(([key, girls]) => ({
    key,
    athleteIds: girls.map(({ athleteId }) => athleteId!),
    licenceIds: girls.map(({ id }) => id),
    payer: girls[0]!.payer,
    title: `Licencia ${year}: falta algo`,
    body: `${girls.map((one) => `Para pedir la licencia ${year} de ${one.givenName} falta ${names(one.lacks.map((paper) => PAPER_WORDS[paper].family))}.`).join(" ")} Sin la licencia no puede competir.`,
  }));
}

/** The kinds, the prices and who had one: where a new year begins. */
export interface LicencePrices {
  kinds: Array<{ name: string; familyCents: number | null; federationCents: number | null }>;
  clubCents: number | null;
  coachCents: number | null;
}
