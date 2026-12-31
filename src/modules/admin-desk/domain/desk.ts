/** What whoever runs Zaltyko sees of each club, and which one needs a hand today. */

export type ClubNote = "written" | "later" | "mine" | "real";
export const CLUB_NOTES = ["written", "later", "mine", "real"] as const satisfies readonly ClubNote[];

export interface DeskClub {
  id: string;
  name: string;
  countryCode: string;
  createdAt: Date;
  athletes: number;
  classes: number;
  lists: number;
  listsLast7Days: number;
  weeksWithLists: number;
  coaches: number;
  families: number;
  owner: { name: string | null; email: string | null; phone: string | null };
  /** The last time that somebody of the club did something that is known. */
  lastSeenAt: Date;
  plan: { code: string; source: string; until: Date | null } | null;
  note: { state: ClubNote; at: Date } | null;
  /** Whoever looks at this panel works in it, or said that it is a trial of hers. */
  mine: boolean;
}

/** The way of a club, from opening to the habit. Its place is the last step it has taken. */
export const STEPS = [
  { id: "abierto", name: "Acaba de abrir", missing: "Le falta traer a sus gimnastas" },
  { id: "gimnastas", name: "Con gimnastas", missing: "Le falta poner el horario" },
  { id: "horario", name: "Con horario", missing: "Le falta pasar la primera lista" },
  { id: "lista", name: "Primera lista", missing: "Ya ha pasado lista: que lo haga otra semana" },
  { id: "habito", name: "Cada semana", missing: "Pasa lista cada semana" },
] as const;

export const stepOf = (club: Pick<DeskClub, "athletes" | "classes" | "lists" | "listsLast7Days" | "weeksWithLists">): number => {
  if (club.weeksWithLists >= 2 && club.listsLast7Days > 0) return 4;
  if (club.lists > 0) return 3;
  if (club.athletes === 0) return 0;
  return club.classes === 0 ? 1 : 2;
};

const DAY = 86_400_000;
export const daysSince = (date: Date, now: Date) => Math.max(0, Math.floor((now.getTime() - date.getTime()) / DAY));

/** It took lists, and none in the last week. */
export const hasStopped = (club: DeskClub, now: Date) =>
  club.lists > 0 && club.listsLast7Days === 0 && daysSince(club.lastSeenAt, now) >= 7;

export const whereItIs = (club: DeskClub, now: Date) =>
  hasStopped(club, now) ? "Ha dejado de pasar lista" : STEPS[stepOf(club)]!.missing;

/** Two days without coming: before that she is still looking around, and a message is a nuisance. */
const QUIET_DAYS = 2;
/** What was said or put off is not asked again for a week. */
const REST_DAYS = 7;

/** The clubs that need a hand, the one to begin with first: who had the habit and lost it, then who was here last. */
export function clubsToHelp(clubs: readonly DeskClub[], now: Date): DeskClub[] {
  return clubs
    .filter((club) => {
      if (club.mine || !club.owner.email || stepOf(club) === 4) return false;
      if (club.note && club.note.state !== "real" && daysSince(club.note.at, now) < REST_DAYS) return false;
      return daysSince(club.lastSeenAt, now) >= QUIET_DAYS;
    })
    .sort(
      (one, other) =>
        Number(hasStopped(other, now)) - Number(hasStopped(one, now)) || other.lastSeenAt.getTime() - one.lastSeenAt.getTime()
    );
}

const HELP = [
  "He visto que ya has abierto {club}. Para empezar basta con pegar la lista de gimnastas tal como la tengas, de un Excel o de WhatsApp, y Zaltyko hace los grupos.",
  "He visto que ya tienes a tus gimnastas en {club}. Con los días y las horas de cada grupo tendrás la primera lista preparada para esa tarde.",
  "He visto que {club} ya tiene gimnastas y horario. Solo queda pasar la primera lista: abre Zaltyko al empezar la clase y toca a quien falte.",
  "He visto que en {club} ya has pasado lista. ¿Cómo ha ido en el gimnasio?",
] as const;
const STOPPED = "He visto que en {club} se pasaba lista y esta última semana no. ¿Ha pasado algo, o hay algo de Zaltyko que estorbe?";

const firstName = (name: string | null) => name?.trim().split(/\s+/)[0] || null;

/** The message, written. She changes it and sends it from her own mail: Zaltyko sends nothing. */
export function helpMessage(club: DeskClub, from: string | null, now: Date): { subject: string; body: string } {
  const say = hasStopped(club, now) ? STOPPED : HELP[Math.min(stepOf(club), 3)]!;
  const name = firstName(club.owner.name);
  const me = firstName(from);
  return {
    subject: `${club.name} en Zaltyko`,
    body: [
      name ? `Hola, ${name}:` : "Hola:",
      `${me ? `Soy ${me}, de Zaltyko. ` : "Te escribo de Zaltyko. "}${say.replace("{club}", club.name)}`,
      "Si te has quedado a medias en algo, contesta a este correo y te ayudo.",
      me ?? "Zaltyko",
    ].join("\n\n"),
  };
}

export const mailTo = (email: string, { subject, body }: { subject: string; body: string }) =>
  `mailto:${encodeURIComponent(email).replace("%40", "@")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

export function planText(plan: DeskClub["plan"], now: Date): string {
  if (!plan || plan.code === "free" || (plan.until && plan.until <= now)) return "Gratis";
  const name = plan.code === "network" ? "Varias sedes" : "Club";
  const how = plan.source === "trial" ? "de prueba" : plan.source === "contract" ? "de regalo" : plan.source === "stripe_subscription" ? "de pago" : "";
  // A gift ends with the day, in UTC: in Madrid it is already the next one.
  const until = plan.until
    ? ` hasta el ${new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: plan.source === "contract" ? "UTC" : "Europe/Madrid" }).format(plan.until)}`
    : "";
  return `${name}${how ? ` ${how}` : ""}${until}`;
}

export function agoText(date: Date, now: Date): string {
  const days = daysSince(date, now);
  if (days === 0) return "hoy";
  if (days === 1) return "ayer";
  if (days < 14) return `hace ${days} días`;
  if (days < 60) return `hace ${Math.floor(days / 7)} semanas`;
  return `hace ${Math.floor(days / 30)} meses`;
}
