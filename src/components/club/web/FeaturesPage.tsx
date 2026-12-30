import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import { Cloth, groupVars, Leotard } from "../Leotard";
import { FamilyPhone } from "./FamilyPhone";
import { BASE3 } from "./pieces";
import { TryFees } from "./TryFees";
import { TryLevel } from "./TryLevel";
import { TryList } from "./TryList";
import { TryWeek } from "./TryWeek";
import { webWidth } from "./WebFrame";

/** What each part does, in the words of the screens. Only what is on in production. */
const MORE = [
  ["Quién entrena cada clase", "Cada clase tiene su entrenadora. Si un día va otra, cambias solo ese día."],
  [
    "Quieren probar",
    "Compartes el enlace de tu club y quien quiera probar deja su nombre. Lo ves en Hoy y respondes tú.",
  ],
  ["El guion de la clase", "Qué toca hoy y en qué orden. Al empezar, se marca lo que se va haciendo."],
  ["Notas para el equipo", "«Le cuesta el equilibrio en barra.» Solo la leen las entrenadoras y tú."],
  ["«Hoy no va»", "La familia avisa con un toque, y la entrenadora lo ve antes de pasar lista."],
  ["Avisos que se contestan", "Escribes a un grupo y cada familia responde Sí o No. Ves quién falta por contestar."],
  ["Tu semana", "Una cosa que hacer por tu club, a quién llamar o qué falta, con el mensaje ya escrito."],
  ["Un ayudante, si lo enciendes", "Le cuentas qué quieres decir y escribe el aviso con inteligencia artificial. Tú lo corriges y lo envías."],
  ["Varias sedes", "Cada una con su hora local, y las cuotas en la moneda de tu país."],
  ["Nada se apunta dos veces", "Si pulsas dos veces o se corta la conexión, Zaltyko lo reconoce."],
  ["Tus datos son tuyos", "Los descargas cuando quieras. Si te vas, cierras el club y se borra todo a los 30 días."],
] as const;

export function FeaturesPage() {
  return (
    <>
      <section aria-labelledby="feature-list" className={cn(webWidth, "py-12 lg:py-20")}>
        <Words id="feature-list" title="La lista, en tres toques">
          Todas empiezan dentro. Tocas a quien falta y guardas. Sin cobertura también: se queda en el móvil y se envía
          sola. Pruébalo con este grupo de ejemplo.
        </Words>
        <div className="mt-8">
          <TryList />
        </div>
      </section>
      <section aria-labelledby="feature-week" className={cn(webWidth, "pb-14 lg:pb-24")}>
        <Words id="feature-week" title="La semana, con los colores de cada grupo">
          Creas la clase una vez: grupo, días, hora y quién la da. Si cambia, la cambias para siempre o solo para un
          día. Toca una clase y pruébalo.
        </Words>
        <div className="mt-8">
          <TryWeek />
        </div>
      </section>
      <Row
        id="feature-record"
        title="Todo de una gimnasta, en una ficha"
        text="Su familia, sus clases, su nivel y lo que debe. La encuentras por su nombre o por el de su madre, y llamas desde ahí mismo."
        piece={<RecordPiece />}
        flip
      />
      <Row
        id="feature-fees"
        title="Quién debe, cuánto y desde cuándo"
        text="Preparas las cuotas de cada familia y apuntas los pagos según llegan. Zaltyko no cobra a las familias: ese dinero va directo a ti."
        piece={<TryFees />}
      />
      <Row
        id="feature-levels"
        title="Niveles con sus elementos, y diploma"
        text="Con la biblioteca, 1.301 elementos de artística y 139 de rítmica, o con los tuyos. Cuando tiene los obligatorios, pasa de nivel e imprimes su diploma."
        piece={<TryLevel />}
        flip
      />
      <Row
        id="feature-families"
        title="Las familias dejan de preguntar"
        text="Cada una ve a su gimnasta y a nadie más: cuándo entrena, si ha venido, su nivel y su cuota. Va incluido en el plan Club."
        piece={<FamilyPhone />}
      />
      <section aria-labelledby="feature-more" className={cn(webWidth, "pb-14 pt-4 lg:pb-24")}>
        <h2 id="feature-more" className="text-[clamp(30px,4vw,48px)] font-bold">
          Y además
        </h2>
        <dl className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {MORE.map(([name, text]) => (
            <div key={name} className="rounded-[22px] bg-club-fill p-5 lg:p-6">
              <dt className="font-club-display text-[22px] font-bold leading-tight">{name}</dt>
              <dd className="mt-1.5 text-club-soft">{text}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );
}

function Words({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <div>
      <h2 id={id} className="max-w-[20ch] text-balance text-[clamp(32px,4.2vw,52px)] font-bold !leading-[1.03]">
        {title}
      </h2>
      <p className="mt-4 max-w-[48ch] text-xl leading-snug text-club-soft">{children}</p>
    </div>
  );
}

function Row({
  id,
  title,
  text,
  piece,
  flip = false,
}: {
  id: string;
  title: string;
  text: string;
  piece: ReactNode;
  flip?: boolean;
}) {
  return (
    <section
      aria-labelledby={id}
      className={cn(webWidth, "grid items-center gap-x-20 gap-y-8 pb-14 lg:grid-cols-2 lg:pb-24")}
    >
      <Words id={id} title={title}>
        {text}
      </Words>
      <div className={cn("min-w-0", flip && "lg:order-first")}>{piece}</div>
    </section>
  );
}

function RecordPiece() {
  return (
    <div className="club overflow-clip rounded-[28px] shadow-[0_0_0_1px_var(--club-line)]">
      <div style={groupVars(BASE3)} className="relative isolate overflow-clip bg-group p-5 text-club-paper sm:p-6">
        <Cloth look={BASE3} />
        <div className="relative flex items-center gap-4">
          <span className="rounded-[20px] bg-club-paper p-2.5">
            <Leotard look={BASE3} name="Alma Vidal" className="w-16" />
          </span>
          <p>
            <b className="block font-club-display text-[28px] font-bold leading-tight">Alma Vidal</b>
            10 años, Base 3
          </p>
        </div>
      </div>
      <dl className="px-5 sm:px-6">
        {[
          ["Cuotas", "Debe 45 €", "Desde el 5 de diciembre", true],
          ["Familia", "Pilar Vidal", "Llamar o escribir por WhatsApp", false],
          ["Últimas clases", "Ha venido a 7 de 8", null, false],
          ["Entrena", "Lunes, miércoles y viernes a las 17:30", "Base 3, con Marta", false],
        ].map(([name, what, more, due]) => (
          <div key={String(name)} className="border-t border-club-line py-3.5 first:border-0">
            <dt className="text-[15px] font-semibold text-club-soft">{name}</dt>
            <dd>
              <b className={cn("font-semibold", due && "text-club-due")}>{what}</b>
              {more ? <span className="block text-club-soft">{more}</span> : null}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
