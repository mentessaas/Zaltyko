/**
 * What a girl chooses for her gymnast. Only these ids are kept: in this browser on the public page, which sends
 * nothing about her, and in the account of her family on her profile (docs/producto/mi-gimnasta.md).
 * Pure data, no imports, so that the app can carry a copy. The leotard is not here: it is her group's.
 */
export const HAIR_STYLES = [
  { id: "mono", name: "Moño" },
  { id: "coleta", name: "Coleta" },
  { id: "trenza", name: "Trenza" },
  { id: "trenzas", name: "Dos trenzas" },
  { id: "monos", name: "Dos moños" },
  { id: "rizos", name: "Rizos" },
  { id: "afro", name: "Afro" },
  { id: "corto", name: "Corto" },
  { id: "melena", name: "Melena" },
  { id: "de-lado", name: "De lado" },
  { id: "tupe", name: "Tupé" },
  { id: "rapado", name: "Rapado" },
] as const;

export const HAIR_COLORS = [
  { id: "negro", name: "Negro", value: "#221a26" },
  { id: "castano-oscuro", name: "Castaño oscuro", value: "#452a22" },
  { id: "castano", name: "Castaño", value: "#7a4a2c" },
  { id: "miel", name: "Miel", value: "#b07a3c" },
  { id: "rubio", name: "Rubio", value: "#e2b65c" },
  { id: "pelirrojo", name: "Pelirrojo", value: "#c2542a" },
  { id: "rosa", name: "Rosa", value: "#e86a9c" },
  { id: "azul", name: "Azul", value: "#3f6be0" },
] as const;

/** Numbered from lighter to darker: a tone, never the name of a people. */
export const SKIN_TONES = ["#ffdcc2", "#f7c5a0", "#e9ab7e", "#d29061", "#b67449", "#955936", "#754228", "#57301f"].map(
  (value, index) => ({ id: `t${index + 1}`, name: `Tono ${index + 1}${index === 0 ? ", el más claro" : index === 7 ? ", el más oscuro" : ""}`, value })
);

export const GLASSES = [
  { id: "no", name: "Sin gafas" },
  { id: "redondas", name: "Redondas" },
  { id: "cuadradas", name: "Cuadradas" },
] as const;

export const BOWS = [
  { id: "no", name: "Sin lazo" },
  { id: "si", name: "Con lazo" },
] as const;

/** Only for whoever trains or runs a club, who have a grown-up body and no bow. */
export const BODIES = [
  { id: "mujer", name: "Mujer" },
  { id: "hombre", name: "Hombre" },
] as const;
export const FACES = [
  { id: "pestanas", name: "Pestañas" },
  { id: "lisa", name: "Lisa" },
  { id: "barba", name: "Barba" },
] as const;

export interface GymnastLook {
  hair: (typeof HAIR_STYLES)[number]["id"];
  hairColor: (typeof HAIR_COLORS)[number]["id"];
  skin: string;
  glasses: (typeof GLASSES)[number]["id"];
  bow: (typeof BOWS)[number]["id"];
}

export type CoachLook = Omit<GymnastLook, "bow"> & { body: (typeof BODIES)[number]["id"]; face: (typeof FACES)[number]["id"] };

export const FIRST_LOOK: GymnastLook = { hair: "coleta", hairColor: "castano", skin: "t3", glasses: "no", bow: "si" };

/** In a singlet he begins with short hair. Everything can be chosen by everybody. */
export const FIRST_BOY_LOOK: GymnastLook = { ...FIRST_LOOK, hair: "tupe", bow: "no" };
export const firstLook = (shape: string): GymnastLook => (shape === "singlet" ? FIRST_BOY_LOOK : FIRST_LOOK);
export const FIRST_COACH_LOOK: CoachLook = { body: "mujer", hair: "melena", hairColor: "castano", skin: "t3", glasses: "no", face: "pestanas" };
export const FIRST_MAN_LOOK: CoachLook = { ...FIRST_COACH_LOOK, body: "hombre", hair: "de-lado", face: "lisa" };
/** The same person with the other body: what was chosen stays, and what nobody touched changes to what goes with it. */
export function withBody(look: CoachLook, body: CoachLook["body"]): CoachLook {
  if (body === look.body) return look;
  const [was, is] = body === "hombre" ? [FIRST_COACH_LOOK, FIRST_MAN_LOOK] : [FIRST_MAN_LOOK, FIRST_COACH_LOOK];
  const beard = body === "mujer" && look.face === "barba";
  return { ...look, body, hair: look.hair === was.hair ? is.hair : look.hair, face: beard || look.face === was.face ? is.face : look.face };
}

const known = (list: ReadonlyArray<{ id: string }>, id: unknown) => list.some((item) => item.id === id);
function readHead(value: unknown): Omit<GymnastLook, "bow"> | null {
  if (typeof value !== "object" || value === null) return null;
  const { hair, hairColor, skin, glasses } = value as Record<string, unknown>;
  if (!known(HAIR_STYLES, hair) || !known(HAIR_COLORS, hairColor) || !known(SKIN_TONES, skin) || !known(GLASSES, glasses)) return null;
  return { hair, hairColor, skin, glasses } as Omit<GymnastLook, "bow">;
}

/** What was kept, or nothing when it is not hers any more: another version, or somebody's hand. */
export function readLook(value: unknown): GymnastLook | null {
  const head = readHead(value);
  const bow = (value as { bow?: unknown } | null)?.bow;
  return head && known(BOWS, bow) ? ({ ...head, bow } as GymnastLook) : null;
}
/** Without a body it was kept before there were two: a beard says which. */
export function readCoachLook(value: unknown): CoachLook | null {
  const head = readHead(value);
  if (!head) return null;
  const { face, body = face === "barba" ? "hombre" : "mujer" } = value as { face?: unknown; body?: unknown };
  return known(FACES, face) && known(BODIES, body) ? ({ ...head, face, body } as CoachLook) : null;
}
