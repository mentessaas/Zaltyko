/** The walk through the demo, in the order that tells the story of an afternoon. */
export const CLUB_DEMO_STEPS = [
  { key: "hoy", invite: "Mira la tarde del club", href: "/demo" },
  { key: "gimnastas", invite: "Ahora, la ficha de una gimnasta", href: "/demo/gimnastas" },
  { key: "horario", invite: "Ahora, el horario de la semana", href: "/demo/clases" },
  { key: "cobros", invite: "Ahora, quién ha pagado y quién no", href: "/demo/cuotas" },
  { key: "familia", invite: "Ahora, lo que ve una familia", href: "/demo/familia" },
] as const;

export type ClubDemoStep = (typeof CLUB_DEMO_STEPS)[number]["key"];
