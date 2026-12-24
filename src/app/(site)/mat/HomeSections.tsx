import Link from "next/link";
import { Check } from "lucide-react";

import { DisclosureAccordion } from "@/components/ui/disclosure-accordion";
import { PUBLIC_PRODUCT_PLANS, formatPlanAmount } from "@/lib/plans/catalog";
import { quoteSpanishVat } from "@/modules/saas-billing/domain/spanish-vat";
import { cn } from "@/lib/utils";
import {
  ESSENTIAL_FAQS,
  ESSENTIAL_FEATURES,
  IMPLEMENTED_HIGHLIGHTS,
  IN_PREPARATION,
} from "@/lib/launch/essential-public-catalog";
import { tapeButtonClass } from "@/app/(site)/mat/PublicPage";
import { ClubBoard } from "./story/ClubBoard";
import { FeesPiece } from "./story/FeesPiece";
import { LevelsPiece } from "./story/LevelsPiece";
import { FamilyPhone } from "./story/FamilyPhone";
import { CoachPiece } from "./story/CoachPiece";
import { ImportPiece } from "./story/ImportPiece";

export function OneBoard(): JSX.Element {
  return <ClubBoard />;
}

export function AfternoonMoments(): JSX.Element {
  return (
    <>
      <Moment
        time="18:15"
        label="Recepción. Una madre pregunta si ya pagó."
        title={
          <>
            Sabes quién ha pagado <TapeBlue>sin abrir la libreta.</TapeBlue>
          </>
        }
        body="Cuotas mensuales por familia: lo emitido, lo recibido y lo que falta, al momento."
        piece={<FeesPiece />}
      />
      <Moment
        flip
        time="18:40"
        label="Pista 1. Vera clava lo que le faltaba."
        title={
          <>
            Cada gimnasta sabe <TapeBlue>qué le falta para subir.</TapeBlue>
          </>
        }
        body="Cada nivel tiene sus elementos. Los marcas desde la pista y, cuando tiene todos los obligatorios, la pasas de nivel y se lleva su diploma."
        piece={<LevelsPiece />}
      />
      <Moment
        time="19:05"
        label="En casa. La familia de Vera abre el móvil."
        title={
          <>
            Las familias ven lo suyo. <TapeBlue>Y nada más.</TapeBlue>
          </>
        }
        body="Con el plan Club, cada familia tiene su portal: horario, avisos, niveles y cuotas. Si un día no va, te avisa con un toque. Lo que has tocado en esta página ya les ha llegado: compruébalo."
        piece={<FamilyPhone />}
      />
      <Moment
        flip
        time="19:10"
        label="Vestuario. Marta cierra su sesión."
        title={
          <>
            Cada entrenadora, <TapeBlue>su tarde.</TapeBlue>
          </>
        }
        body="Entra con su propia cuenta, ve las sesiones de hoy de sus sedes, con las suyas primero, y pasa lista desde el móvil. Los cobros, el plan y los ajustes se quedan en dirección."
        piece={<CoachPiece />}
      />
    </>
  );
}

function TapeBlue({ children }: { children: React.ReactNode }): JSX.Element {
  return <span className="tape-strip tape-strip-blue">{children}</span>;
}

function Moment({
  time,
  label,
  title,
  body,
  piece,
  flip = false,
}: {
  time: string;
  label: string;
  title: React.ReactNode;
  body: string;
  piece: React.ReactNode;
  flip?: boolean;
}): JSX.Element {
  return (
    <section
      aria-labelledby={`moment-${time}`}
      data-story-label="HOY"
      data-story-time={time}
      data-story-flow
      className={cn(
        "relative overflow-hidden border-b border-chalk-line",
        time === "18:15" || time === "19:05" ? "chalk-field" : "bg-white"
      )}
    >
      <p
        aria-hidden="true"
        className={cn(
          "ghost-time top-1/2 -translate-y-1/2 text-[clamp(9rem,27vw,25rem)]",
          flip ? "left-[-1.5vw]" : "right-[-1.5vw]"
        )}
      >
        {time}
      </p>
      <div className="mx-auto max-w-[1280px] px-[clamp(20px,4vw,56px)] relative z-[1] grid min-w-0 items-center gap-[clamp(32px,6vw,96px)] py-[clamp(56px,6.2vw,90px)] lg:grid-cols-2">
        <div className={cn("min-w-0", flip && "lg:order-2")}>
          <p className="mb-[22px] flex flex-wrap items-baseline gap-[14px]">
            <b className="font-display text-[clamp(3rem,5.2vw,4.75rem)] font-black leading-[0.9] tabular text-mat [font-stretch:64%]">
              {time}
            </b>
            <span className="text-[1.0625rem] font-semibold leading-tight text-ramp-600">
              {label}
            </span>
          </p>
          <h2
            id={`moment-${time}`}
            className="font-display font-black uppercase leading-[0.88] tracking-[-0.012em] [font-stretch:64%] [text-wrap:balance] text-[clamp(2.5rem,5.4vw,5rem)]"
          >
            {title}
          </h2>
          <p className="mt-[26px] max-w-[30rem] text-[1.1875rem] leading-relaxed text-ramp-600">
            {body}
          </p>
        </div>
        <div className="flex min-w-0 items-center justify-center">{piece}</div>
      </div>
    </section>
  );
}

export function SpeaksGymnastics(): JSX.Element {
  return (
    <section aria-labelledby="speaks-title" className="mat-field">
      <div className="relative mx-auto max-w-[1280px] px-[clamp(20px,4vw,56px)] py-[clamp(64px,6.6vw,96px)]">
        <h2
          id="speaks-title"
          className="font-display font-black uppercase leading-[0.88] tracking-[-0.012em] [font-stretch:64%] [text-wrap:balance] text-[clamp(3.25rem,9vw,8.5rem)]"
        >
          Habla <span className="tape-strip">gimnasia.</span>
        </h2>
        <div className="mt-10 grid gap-[26px] lg:grid-cols-3 lg:gap-9">
          <div className="border-t-[3px] border-white pt-[18px]">
            <h3 className="font-display font-black uppercase leading-[0.88] tracking-[-0.012em] [font-stretch:64%] [text-wrap:balance] text-[2rem]">
              Artística y rítmica
            </h3>
            <p className="mt-3 text-[1.0625rem] leading-relaxed text-white/90">
              Gimnastas, grupos, aparatos, niveles y sesiones. Ni socios ni
              membresías de un programa genérico.
            </p>
            <p className="mt-4 flex flex-wrap gap-x-5">
              <Link href="/gimnasia-artistica" className="inline-flex min-h-11 items-center font-bold text-white underline decoration-2 underline-offset-[5px]">Gimnasia artística</Link>
              <Link href="/gimnasia-ritmica" className="inline-flex min-h-11 items-center font-bold text-white underline decoration-2 underline-offset-[5px]">Gimnasia rítmica</Link>
            </p>
          </div>
          <div className="border-t-[3px] border-white pt-[18px]">
            <h3 className="font-display font-black uppercase leading-[0.88] tracking-[-0.012em] [font-stretch:64%] [text-wrap:balance] text-[2rem]">
              En tu idioma
            </h3>
            <p className="mt-3 text-[1.0625rem] leading-relaxed text-white/90">
              Hecho en español, con las palabras del pabellón. Atención por
              correo en español.
            </p>
          </div>
          <div className="border-t-[3px] border-white pt-[18px]">
            <h3 className="font-display font-black uppercase leading-[0.88] tracking-[-0.012em] [font-stretch:64%] [text-wrap:balance] text-[2rem]">
              Tu sede, tu hora
            </h3>
            <p className="mt-3 text-[1.0625rem] leading-relaxed text-white/90">
              Cada sede con su zona horaria. La academia trabaja en euros o en
              pesos mexicanos.
            </p>
            <p className="mt-4 flex flex-wrap gap-x-5">
              <Link href="/espana" className="inline-flex min-h-11 items-center font-bold text-white underline decoration-2 underline-offset-[5px]">España</Link>
              <Link href="/mexico" className="inline-flex min-h-11 items-center font-bold text-white underline decoration-2 underline-offset-[5px]">México</Link>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

export function FirstDay(): JSX.Element {
  return (
    <section
      aria-labelledby="first-day-title"
      className="relative overflow-hidden border-b border-chalk-line chalk-field"
    >
      <p
        aria-hidden="true"
        className="ghost-time right-[-1.5vw] top-1/2 -translate-y-1/2 text-[clamp(9rem,27vw,25rem)]"
      >
        DÍA 1
      </p>
      <div className="mx-auto max-w-[1280px] px-[clamp(20px,4vw,56px)] relative z-[1] grid min-w-0 items-center gap-[clamp(32px,6vw,96px)] py-[clamp(56px,6.2vw,90px)] lg:grid-cols-2">
        <div className="min-w-0">
          <p className="mb-[22px] flex flex-wrap items-baseline gap-[14px]">
            <b className="font-display text-[clamp(3rem,5.2vw,4.75rem)] font-black leading-[0.9] tabular text-mat [font-stretch:64%]">
              Día 1
            </b>
            <span className="text-[1.0625rem] font-semibold leading-tight text-ramp-600">
              No empiezas de cero.
            </span>
          </p>
          <h2
            id="first-day-title"
            className="font-display font-black uppercase leading-[0.88] tracking-[-0.012em] [font-stretch:64%] [text-wrap:balance] text-[clamp(2.5rem,5.4vw,5rem)]"
          >
            Trae tu Excel. <TapeBlue>Lo revisas antes de guardar.</TapeBlue>
          </h2>
          <p className="mt-[26px] max-w-[30rem] text-[1.1875rem] leading-relaxed text-ramp-600">
            Subes tus gimnastas con sus tutores y su grupo. Ves cada fila antes
            de guardarla, y las repetidas no se crean dos veces.
          </p>
          <Link href="/pasar-de-excel" className="mt-6 inline-flex min-h-11 items-center font-bold text-mat underline decoration-2 underline-offset-[5px]">Cómo pasar de Excel a Zaltyko</Link>
        </div>
        <div className="flex min-w-0 items-center justify-center">
          <ImportPiece />
        </div>
      </div>
    </section>
  );
}

export function TryIt(): JSX.Element {
  return (
    <section aria-labelledby="try-title" className="chalk-field">
      <div className="relative mx-auto max-w-[1280px] px-[clamp(20px,4vw,56px)] grid min-w-0 items-end gap-12 py-[clamp(64px,6.6vw,96px)] lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
        <div className="min-w-0">
          <h2
            id="try-title"
            className="font-display font-black uppercase leading-[0.88] tracking-[-0.012em] [font-stretch:64%] [text-wrap:balance] text-[clamp(2.75rem,7vw,6.5rem)]"
          >
            No te lo creas. <TapeBlue>Tócalo.</TapeBlue>
          </h2>
          <p className="mt-6 max-w-[34rem] text-[1.1875rem] leading-relaxed text-ramp-600">
            Club Demo Cinta Azul es una academia inventada, con sus gimnastas,
            sus dos sedes y sus cuotas. Recorre el panel como lo haría su
            dirección, sin registrarte. Nada se guarda.
          </p>
          <Link
            href="/demo?origen=inicio"
            className="mt-[30px] inline-flex min-h-14 items-center justify-center rounded-md bg-mat px-8 text-[1.0625rem] font-extrabold text-white transition-colors hover:bg-mat-deep"
          >
            Entrar en la demo
          </Link>
        </div>
        <div className="min-w-0 border-t-[3px] border-mat-night pt-[18px]">
          <p className="floor-label text-[0.8125rem] leading-[1.1rem] text-ramp-600">
            Clubes de Málaga
          </p>
          <p className="mt-3 font-display text-[clamp(3.5rem,6vw,5.5rem)] font-black leading-[0.9] tabular text-mat [font-stretch:64%]">
            24,90 €<small className="text-[0.28em] text-ramp-600"> /mes</small>
          </p>
          <p className="mt-3">
            Precio de fundador en Club durante 12 meses, para los 10 primeros
            clubes.
          </p>
        </div>
      </div>
    </section>
  );
}

export function ImplementedNow(): JSX.Element {
  const items = [
    ...ESSENTIAL_FEATURES.map((f) => ({
      id: `module-${f.id}`,
      title: f.label,
      content: (
        <>
          <ul className="list-disc pl-5">
            {f.features.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          <p className="mt-2">{f.impact}</p>
        </>
      ),
    })),
    ...IMPLEMENTED_HIGHLIGHTS.map((h) => ({
      id: `highlight-${h.id}`,
      title: h.title,
      content: <p>{h.text}</p>,
    })),
  ];
  return (
    <section
      aria-labelledby="implemented-title"
      className="chalk-field border-b border-chalk-line"
    >
      <div className="relative mx-auto max-w-[1280px] px-[clamp(20px,4vw,56px)] py-[clamp(64px,6.6vw,96px)]">
        <h2
          id="implemented-title"
          className="font-display font-black uppercase leading-[0.88] tracking-[-0.012em] [font-stretch:64%] [text-wrap:balance] text-[clamp(2.5rem,5.4vw,5rem)]"
        >
          Todo lo que ya hace hoy
        </h2>
        <DisclosureAccordion
          items={items}
          exclusive={false}
          className="mt-9 rounded-none border-x-0 border-b-0 border-t-[3px] border-t-mat-night bg-transparent lg:columns-2 lg:gap-12"
          classNames={{
            item: "break-inside-avoid bg-transparent",
            trigger:
              "px-0 py-4 text-base font-bold text-mat-night hover:bg-transparent group-open:text-mat",
            marker: "text-mat",
            content: "px-0 pb-5 text-base leading-relaxed text-ramp-600",
          }}
        />
        {IN_PREPARATION.length > 0 && (
          <div className="mt-10">
            <h3 className="floor-label text-[0.8125rem] leading-[1.1rem] text-mat-night">
              En preparación
            </h3>
            <p className="mt-2 text-sm text-ramp-600">
              Todavía no disponible, sin fecha comprometida.
            </p>
            <ul className="mt-4 border-t border-chalk-line">
              {(
                IN_PREPARATION as readonly {
                  id: string;
                  title: string;
                  text: string;
                }[]
              ).map((item) => (
                <li
                  key={item.id}
                  className="border-b border-chalk-line py-3 text-ramp-600"
                >
                  <b>{item.title}</b>
                  <p>{item.text}</p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

const PLAN_QUESTION: Record<string, string> = {
  free: "¿Empiezas a ordenar el club?",
  club: "¿El club ya va en serio?",
};

export function PlansLine(): JSX.Element {
  return (
    <section
      aria-labelledby="plans-title"
      className="border-y border-chalk-line bg-white"
    >
      <div className="relative mx-auto max-w-[1280px] px-[clamp(20px,4vw,56px)] py-[clamp(64px,6.6vw,96px)]">
        <h2
          id="plans-title"
          className="font-display font-black uppercase leading-[0.88] tracking-[-0.012em] [font-stretch:64%] [text-wrap:balance] text-[clamp(2.5rem,5.4vw,5rem)]"
        >
          Dos planes. <TapeBlue>Elige por dónde vas.</TapeBlue>
        </h2>
        <div className="mt-9 grid gap-7 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
          {PUBLIC_PRODUCT_PLANS.map((plan) => (
            <div
              key={plan.code}
              className={cn(
                "border-t-[3px] border-mat-night pt-[22px]",
                plan.code === "club" &&
                  "mat-field rounded-lg border-0 px-[30px] pb-[30px] pt-7 text-white shadow-[inset_0_0_0_3px_rgba(255,255,255,0.85),0_40px_60px_-40px_rgba(11,20,48,0.7)]"
              )}
            >
              <p
                className={cn(
                  "floor-label text-[0.8125rem] leading-[1.1rem]",
                  plan.code === "club" ? "text-mat-lane" : "text-ramp-600"
                )}
              >
                {plan.publicName}
              </p>
              <p className="mt-2 font-display text-[1.875rem] font-black uppercase leading-none [font-stretch:64%]">
                {PLAN_QUESTION[plan.code] ?? "¿Qué necesita tu academia?"}
              </p>
              <p
                className={cn(
                  "mt-4 font-display text-[clamp(4rem,6.4vw,6rem)] font-black leading-[0.9] tabular [font-stretch:64%]",
                  plan.code === "club" ? "text-white" : "text-mat-deep"
                )}
              >
                {plan.priceEurCents === 0
                  ? "0 €"
                  : formatPlanAmount(
                      quoteSpanishVat(plan.priceEurCents).totalCents
                    )}
                {plan.priceEurCents !== 0 && (
                  <small
                    className={cn(
                      "text-[0.2em] tracking-normal",
                      plan.code === "club" ? "text-mat-lane" : "text-ramp-600"
                    )}
                  >
                    {" "}
                    /mes, IVA incluido
                  </small>
                )}
              </p>
              <ul
                className={cn(
                  "mt-5 border-t border-chalk-line",
                  plan.code === "club" && "border-white/30"
                )}
              >
                {plan.features.map((feature) => (
                  <li
                    key={feature}
                    className={cn(
                      "border-b border-chalk-line py-3",
                      plan.code === "club" && "border-white/30"
                    )}
                  >
                    {feature}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="mt-[22px] text-[0.9375rem] text-ramp-600">
          Precios con IVA incluido. Prueba Club durante 30 días, sin tarjeta.{" "}
          <Link
            href="/pricing"
            className="inline-flex min-h-11 items-center font-bold underline decoration-2 underline-offset-[5px]"
          >
            Comparar planes
          </Link>
        </p>
      </div>
    </section>
  );
}

export function MatFaq() {
  const items = ESSENTIAL_FAQS.map((faq, i) => ({
    id: `faq-${i}`,
    title: faq.question,
    content: <p>{faq.answer}</p>,
  }));
  return (
    <section
      aria-labelledby="faq-title"
      className="chalk-field border-y border-chalk-line"
    >
      <div className="mx-auto grid max-w-7xl gap-10 px-6 py-20 sm:px-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:px-14 lg:py-28">
        <div>
          <h2
            id="faq-title"
            className="font-display text-[clamp(2.25rem,5vw,4rem)] font-black uppercase leading-[0.92] text-mat-night"
          >
            Preguntas
            <br />
            de dirección
          </h2>
          <p className="mt-6 max-w-sm text-ramp-600">
            ¿Otra duda?{" "}
            <a
              href="mailto:hola@zaltyko.com"
              className="font-semibold text-mat underline decoration-2"
            >
              hola@zaltyko.com
            </a>
            . Atención por email en días laborables.
          </p>
        </div>
        <DisclosureAccordion
          items={items}
          defaultOpen={["faq-1"]}
          className="rounded-none border-x-0 border-b-0 border-t-[3px] border-t-mat-night bg-transparent"
          classNames={{
            item: "bg-transparent open:bg-white/70",
            trigger:
              "px-0 py-5 text-lg font-bold text-mat-night hover:bg-transparent group-open:text-mat sm:px-2",
            marker: "text-mat",
            content:
              "px-0 pb-6 text-base leading-relaxed text-ramp-600 sm:px-2",
          }}
        />
      </div>
    </section>
  );
}

export function MatClose(): JSX.Element {
  return (
    <section
      aria-labelledby="close-title"
      data-story-label="ESTA NOCHE"
      data-story-time="22:14"
      className="night-field relative overflow-hidden"
    >
      <p
        aria-hidden="true"
        className="ghost-time ghost-time-night right-[-2vw] top-[4%] text-[clamp(11rem,34vw,31rem)]"
      >
        22:14
      </p>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[18px_clamp(12px,2vw,24px)] z-[1] border-[3px] border-white/80"
      />
      <div className="mx-auto max-w-[1280px] px-[clamp(20px,4vw,56px)] relative z-[2] py-[clamp(88px,8.6vw,124px)]">
        <p className="floor-label mb-[18px] text-[0.8125rem] leading-[1.1rem] text-mat-lane">
          Esta noche, en casa
        </p>
        <h2
          id="close-title"
          className="font-display font-black uppercase leading-[0.88] tracking-[-0.012em] [font-stretch:64%] [text-wrap:balance] max-w-[14ch] text-[clamp(2.75rem,7.4vw,7rem)]"
        >
          Son las 22:14 y{" "}
          <span className="tape-strip">no hay nada que cuadrar.</span>
        </h2>
        <ul className="mt-11 flex flex-wrap gap-x-10 gap-y-3">
          {[
            "Listas pasadas en la pista",
            "Cuotas a la vista",
            "Familias informadas",
          ].map((item) => (
            <li
              key={item}
              className="flex min-h-11 items-center gap-3 text-[1.1875rem] font-semibold"
            >
              <Check aria-hidden="true" className="h-8 w-8 text-mat-lane" />
              {item}
            </li>
          ))}
        </ul>
        <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Link href="/auth/register?role=owner" className={tapeButtonClass}>
            Crear academia gratis
          </Link>
          <span className="font-semibold text-white">
            <Link
              href="/demo?origen=inicio"
              className="inline-flex min-h-11 items-center font-bold underline decoration-2 underline-offset-[5px]"
            >
              Ver demo
            </Link>{" "}
            sin registrarte
          </span>
          <small className="basis-full text-[0.9375rem] text-white/85">
            Gratis hasta 30 gimnastas. Sin tarjeta.
          </small>
        </div>
      </div>
    </section>
  );
}
