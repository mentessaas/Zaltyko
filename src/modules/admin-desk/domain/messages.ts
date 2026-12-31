import { MARKET_ACCESS_DISCIPLINES, MARKET_ACCESS_ROLES, MarketAccessRequestSchema } from "@/lib/growth/market-access";

/** What somebody wrote on the contact page, as it is kept. */
export interface DeskMessage {
  id: string;
  name: string;
  email: string;
  club: string | null;
  reason: string;
  /** Her words, and nothing else. */
  text: string;
  /** What the form asked her apart from them. */
  facts: string | null;
  at: Date;
  answered: boolean;
}

export const REASONS: Record<string, string> = {
  demo: "Quiere ver cómo funciona",
  network: "Tiene varias sedes",
  sales: "Pregunta antes de empezar",
  migracion: "Quiere traer sus datos",
  support: "Necesita ayuda",
  billing: "Pregunta por los cobros",
  partnership: "Propone colaborar",
  market_access: "Escribe desde otro país",
};

/** The form for other countries keeps its answers with the message: they were shown as code. */
export function readMessage(reason: string, stored: string): Pick<DeskMessage, "text" | "facts"> {
  if (reason !== "market_access") return { text: stored, facts: null };
  try {
    const { message, countryName, role, disciplines } = JSON.parse(stored) as Record<string, unknown>;
    const asked = MarketAccessRequestSchema.safeParse({ countryName, role, disciplines });
    if (!asked.success || typeof message !== "string") return { text: stored, facts: null };
    const { data } = asked;
    return {
      text: message,
      facts: [
        data.countryName,
        MARKET_ACCESS_ROLES.find(({ value }) => value === data.role)?.label,
        data.disciplines.map((one) => MARKET_ACCESS_DISCIPLINES.find(({ value }) => value === one)?.label).join(", "),
      ].join(". "),
    };
  } catch {
    return { text: stored, facts: null };
  }
}

/** A mail address that is too long does not open: her words go cut, only to know which message it was. */
const QUOTED = 500;

/** The start of an answer: her name, room to write, and what she said below. */
export function answerTo({ name, text }: Pick<DeskMessage, "name" | "text">, from: string | null): { subject: string; body: string } {
  const first = (full: string | null) => full?.trim().split(/\s+/)[0] || null;
  const said = text.length > QUOTED ? `${text.slice(0, QUOTED).trimEnd()}…` : text;
  return {
    subject: "Tu mensaje a Zaltyko",
    body: [`Hola, ${first(name) ?? ""}:`.replace(", :", ":"), "", first(from) ?? "Zaltyko", said.replace(/^/gm, "> ")].join("\n\n"),
  };
}
