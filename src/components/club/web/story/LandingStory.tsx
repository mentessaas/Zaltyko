"use client";

import { webLook } from "../looks";
import {
  ApparatusScene,
  BodyScene,
  LibraryScene,
  MexicoClocks,
  PreviewScene,
  RfegScene,
  ScriptScene,
  SpainClocks,
} from "./LandingPieces";
import { ExcelScene, FeesScene, LevelScene, ListScene, PesosScene } from "./ScenePieces";
import { Story, type StoryScene } from "./Story";

type Slug = "gimnasia-artistica" | "gimnasia-ritmica" | "espana" | "mexico" | "pasar-de-excel";
/** The first scene takes its words from the page. */
type Opening = Omit<StoryScene, "title" | "text"> & { text?: string };

const OPENINGS: Record<Slug, Opening> = {
  "gimnasia-artistica": { id: "inicio", short: "Artística", clip: "mortal", look: webLook("frambuesa", "v") },
  "gimnasia-ritmica": {
    id: "inicio",
    short: "Rítmica",
    clip: "rueda",
    look: webLook("violeta", "wave"),
    text: "Niveles, listas y cuotas para tus grupos y tus conjuntos.",
  },
  espana: {
    id: "inicio",
    short: "España",
    clip: "mortal",
    look: webLook("granate", "gems"),
    text: "El IVA ya va dentro del precio, y los niveles RFEG 2027 están listos para cargar.",
  },
  mexico: {
    id: "inicio",
    short: "México",
    clip: "mortal",
    look: webLook("esmeralda", "diag"),
    text: "Tu academia en pesos, y cada sede con su hora.",
  },
  "pasar-de-excel": {
    id: "inicio",
    short: "Tu Excel",
    clip: "rueda",
    look: webLook("mandarina", "sun"),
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
      title: "La entrenadora sabe qué toca",
      text: "El guion de la clase, con elementos de la biblioteca.",
      Piece: ScriptScene,
      steps: 3,
    },
  ],
  "gimnasia-ritmica": [
    {
      id: "elementos",
      short: "Los elementos",
      clip: "rueda",
      look: webLook("mandarina", "sun"),
      title: "139 elementos, con su símbolo",
      text: "Saltos, equilibrios y rotaciones del Código, con su valor.",
      Piece: BodyScene,
      steps: 2,
    },
    {
      id: "aparatos",
      short: "Los aparatos",
      clip: "rueda",
      look: webLook("turquesa", "wave"),
      yaw: 180,
      title: "Un nivel para cada aparato",
      text: "Tu equipo decide qué pide cada uno.",
      Piece: ApparatusScene,
      steps: 6,
    },
    {
      id: "cuotas",
      short: "Las cuotas",
      clip: "rueda",
      look: webLook("frambuesa", "v"),
      title: "Cuotas al día, sin libreta",
      text: "Apuntas cada pago y ves lo que falta.",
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
      title: "Los niveles RFEG, listos para cargar",
      text: "Diez de femenina y cinco de masculina.",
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
      title: "Las cuotas, en pesos",
      text: "Apuntas cada pago y ves lo que falta.",
      Piece: PesosScene,
      steps: 2,
    },
    {
      id: "sedes",
      short: "Las sedes",
      clip: "pirueta",
      look: webLook("frambuesa", "v"),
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
