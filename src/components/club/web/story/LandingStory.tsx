"use client";

import { webLook } from "../looks";
import {
  ApparatusScene,
  LibraryScene,
  MexicoClocks,
  PreviewScene,
  RfegScene,
  ScriptScene,
  SpainClocks,
} from "./LandingPieces";
import { ExcelScene, FeesScene, LevelScene, ListScene, PesosScene } from "./ScenePieces";
import { Story, type StoryScene } from "./Story";
import { DARK, PALE, TAN } from "./who";

type Slug = "gimnasia-artistica" | "gimnasia-ritmica" | "espana" | "mexico" | "pasar-de-excel";
/** The first scene takes its words from the page. */
type Opening = Omit<StoryScene, "title" | "text"> & { text?: string };

const OPENINGS: Record<Slug, Opening> = {
  "gimnasia-artistica": { id: "inicio", short: "Artística", clip: "mortal", look: webLook("frambuesa", "v"), who: TAN },
  "gimnasia-ritmica": {
    id: "inicio",
    short: "Rítmica",
    clip: "rueda",
    look: webLook("violeta", "wave"),
    who: PALE,
    text: "Niveles, listas y cuotas para tus grupos y tus conjuntos.",
  },
  espana: {
    id: "inicio",
    short: "España",
    clip: "mortal",
    look: webLook("granate", "gems"),
    who: PALE,
    text: "El IVA ya va dentro del precio, y los niveles RFEG 2027 están listos para cargar.",
  },
  mexico: {
    id: "inicio",
    short: "México",
    clip: "mortal",
    look: webLook("esmeralda", "diag"),
    who: TAN,
    text: "Tu academia en pesos, y cada sede con su hora.",
  },
  "pasar-de-excel": {
    id: "inicio",
    short: "Tu Excel",
    clip: "rueda",
    look: webLook("mandarina", "sun"),
    who: DARK,
    text: "Subes tu hoja y cada gimnasta aparece en su grupo.",
  },
};

/** What comes after, page by page. Everything it says has to be true today. */
const REST: Record<Slug, readonly StoryScene[]> = {
  "gimnasia-artistica": [
    {
      id: "elementos",
      short: "Los elementos",
      clip: "rueda",
      look: webLook("violeta", "wave"),
      who: PALE,
      title: "1.301 elementos, ya dentro",
      text: "Escribes unas letras y sale, con su aparato y su valor.",
      Piece: LibraryScene,
      steps: 3,
    },
    {
      id: "niveles",
      short: "Los niveles",
      clip: "pirueta",
      look: webLook("esmeralda", "diag"),
      who: DARK,
      title: "Del elemento al diploma",
      text: "Marcas lo que le sale. Con todo hecho, pasa de nivel.",
      Piece: LevelScene,
      steps: 5,
    },
    {
      id: "guion",
      short: "El guion",
      clip: "mortal",
      look: webLook("noche", "gems"),
      who: TAN,
      title: "La entrenadora sabe qué toca",
      text: "El guion de la clase, con elementos de la biblioteca.",
      Piece: ScriptScene,
      steps: 3,
    },
  ],
  "gimnasia-ritmica": [
    {
      id: "aparatos",
      short: "Los aparatos",
      clip: "rueda",
      look: webLook("turquesa", "wave"),
      who: TAN,
      yaw: 180,
      title: "Un nivel para cada aparato",
      text: "Tu equipo escribe qué pide cada uno.",
      Piece: ApparatusScene,
      steps: 6,
    },
    {
      id: "cuotas",
      short: "Las cuotas",
      clip: "rueda",
      look: webLook("frambuesa", "v"),
      who: DARK,
      title: "Cuotas al día, sin libreta",
      text: "Apuntas cada pago al recibirlo y ves lo que falta.",
      Piece: FeesScene,
      steps: 2,
    },
  ],
  espana: [
    {
      id: "sedes",
      short: "Las sedes",
      clip: "rueda",
      look: webLook("mandarina", "sun"),
      who: DARK,
      title: "Península o Canarias, cada sede a su hora",
      text: "El horario de cada una sale en su reloj.",
      Piece: SpainClocks,
      steps: 4,
    },
    {
      id: "niveles",
      short: "Niveles RFEG",
      clip: "pirueta",
      look: webLook("violeta", "wave"),
      who: TAN,
      title: "Los niveles RFEG, listos para cargar",
      text: "En masculina, de Base 1 a Base 5.",
      Piece: RfegScene,
      steps: 5,
    },
  ],
  mexico: [
    {
      id: "cuotas",
      short: "En pesos",
      clip: "rueda",
      look: webLook("mandarina", "sun"),
      who: DARK,
      title: "Las cuotas, en pesos",
      text: "Apuntas cada pago al recibirlo y ves lo que falta.",
      Piece: PesosScene,
      steps: 2,
    },
    {
      id: "sedes",
      short: "Las sedes",
      clip: "pirueta",
      look: webLook("frambuesa", "v"),
      who: PALE,
      title: "De Tijuana a Cancún, cada una a su hora",
      text: "El horario de cada sede sale en su reloj.",
      Piece: MexicoClocks,
      steps: 4,
    },
  ],
  "pasar-de-excel": [
    {
      id: "revisar",
      short: "Lo revisas",
      clip: "pirueta",
      look: webLook("cielo", "band"),
      who: TAN,
      title: "Primero lo ves, luego se guarda",
      text: "Cada fila dice si entra, si se repite o qué le falta.",
      Piece: PreviewScene,
      steps: 4,
    },
    {
      id: "grupos",
      short: "Entran",
      clip: "mortal",
      look: webLook("esmeralda", "diag"),
      who: TAN,
      title: "Cada una, en su grupo",
      text: "Gimnastas, tutores y grupos, todo de una vez.",
      Piece: ExcelScene,
      steps: 4,
    },
    {
      id: "lista",
      short: "La lista",
      clip: "rueda",
      look: webLook("frambuesa", "v"),
      who: DARK,
      title: "Y esta tarde, la primera lista",
      text: "Tocas a quien falta y guardas.",
      Piece: ListScene,
      steps: 3,
    },
  ],
};
/** Made once: the story starts again when its scenes are other ones. */
const made = new Map<string, readonly StoryScene[]>();

interface LandingStoryProps {
  slug: Slug;
  title: string;
  lead: string;
  ticks: readonly string[];
}

/** How each landing page begins. */
export function LandingStory({ slug, title, lead, ticks }: LandingStoryProps) {
  if (!made.has(slug)) made.set(slug, [{ text: lead, ...OPENINGS[slug], title }, ...REST[slug]]);
  return (
    <Story
      label={title}
      scenes={made.get(slug)!}
      origin={slug}
      note={
        <ul className="grid gap-0.5">
          {ticks.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      }
    />
  );
}
