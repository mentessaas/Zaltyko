/** Every piece of advice there is, with the name it has where the club chooses which ones it wants. */
export const ADVICE_NAMES = {
  contestar: "Contestar a quien pide una prueba",
  decidir: "Llamar a quien probó y no ha decidido",
  enlace: "Activar el enlace para pedir una prueba",
  horario: "Publicar los grupos con sitio",
  amiga: "Hacer una clase abierta",
  ausentes: "Llamar a quien ha dejado de venir",
  fuga: "Mirar un grupo que pierde gimnastas",
  nuevas: "Preguntar a quien lleva un mes",
  secundaria: "Hablar con quien pasa a secundaria",
  cobrar: "Pedir las cuotas atrasadas",
  listas: "Completar listas sin pasar",
  renovar: "Preguntar quién sigue el curso que viene",
} as const;
export type AdviceId = keyof typeof ADVICE_NAMES;
export const ADVICE_IDS = Object.keys(ADVICE_NAMES) as [AdviceId, ...AdviceId[]];
