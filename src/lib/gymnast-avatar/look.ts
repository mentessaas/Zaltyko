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

export interface GymnastLook {
  hair: (typeof HAIR_STYLES)[number]["id"];
  hairColor: (typeof HAIR_COLORS)[number]["id"];
  skin: string;
  glasses: (typeof GLASSES)[number]["id"];
  bow: (typeof BOWS)[number]["id"];
}

export const FIRST_LOOK: GymnastLook = { hair: "coleta", hairColor: "castano", skin: "t3", glasses: "no", bow: "si" };

/** What was kept on the phone, or nothing when it is not hers any more: another version, or somebody's hand. */
export function readLook(value: unknown): GymnastLook | null {
  if (typeof value !== "object" || value === null) return null;
  const { hair, hairColor, skin, glasses, bow } = value as Record<string, unknown>;
  const known = (list: ReadonlyArray<{ id: string }>, id: unknown) => list.some((item) => item.id === id);
  if (!known(HAIR_STYLES, hair) || !known(HAIR_COLORS, hairColor) || !known(SKIN_TONES, skin)) return null;
  if (!known(GLASSES, glasses) || !known(BOWS, bow)) return null;
  return { hair, hairColor, skin, glasses, bow } as GymnastLook;
}
