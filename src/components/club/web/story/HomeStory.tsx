"use client";

import { webLook } from "../looks";
import { ExcelScene, FeesScene, LevelScene, ListScene } from "./ScenePieces";
import { Story, type StoryScene } from "./Story";
import { DARK, PALE, TAN } from "./who";

/** What Zaltyko does, scene by scene. Everything it says has to be true today. */
const SCENES: readonly StoryScene[] = [
  {
    id: "inicio",
    short: "Inicio",
    clip: "pirueta",
    look: webLook("violeta", "wave"),
    who: TAN,
    title: "El software de tu academia de gimnasia",
    text: "Grupos, clases, listas y cuotas en un solo sitio.",
  },
  {
    id: "lista",
    short: "La lista",
    clip: "rueda",
    look: webLook("mandarina", "sun"),
    who: DARK,
    title: "Pasa lista en tres toques",
    text: "Tocas a quien falta y guardas. También sin cobertura.",
    Piece: ListScene,
    steps: 3,
  },
  {
    id: "cuotas",
    short: "Las cuotas",
    clip: "mortal",
    look: webLook("granate", "gems"),
    who: PALE,
    title: "Quién debe, cuánto y desde cuándo",
    text: "Apuntas cada pago al recibirlo y ves lo que falta.",
    Piece: FeesScene,
    steps: 2,
  },
  {
    id: "excel",
    short: "Tu Excel",
    clip: "pirueta",
    look: webLook("frambuesa", "v"),
    who: PALE,
    title: "Tu Excel, convertido en club",
    text: "Pegas tu lista y ya tienes grupos y gimnastas.",
    Piece: ExcelScene,
    steps: 4,
  },
  {
    id: "niveles",
    short: "Los niveles",
    clip: "mortal",
    look: webLook("esmeralda", "diag"),
    who: TAN,
    title: "Sabes quién puede subir de nivel",
    text: "Con todos sus elementos, pasa y sale su diploma.",
    Piece: LevelScene,
    steps: 5,
  },
];

export function HomeStory() {
  return (
    <Story label="Qué hace Zaltyko" scenes={SCENES} origin="inicio" note="Gratis hasta 30 gimnastas. Sin tarjeta." />
  );
}
