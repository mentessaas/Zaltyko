"use client";

import { useEffect, useRef } from "react";

const THINGS = [
  {
    y: -70,
    x: 40,
    content: (
      <>
        <p className="border-b border-chalk-line px-[14px] py-2.5 text-[0.8125rem] font-extrabold text-ramp-600">
          asistencia_base3_v7 (final).xlsx
        </p>
        <div className="grid grid-cols-[1.7fr_repeat(5,1fr)] text-xs text-ramp-500">
          {[
            "Nombre",
            "L",
            "X",
            "S",
            "L",
            "X",
            "Lucía",
            "x",
            "x",
            "",
            "x",
            "?",
            "Martina",
            "x",
            "",
            "x",
            "x",
            "?",
            "Vera",
            "",
            "x",
            "x",
            "?",
            "?",
            "Noa",
            "x",
            "x",
            "x",
            "",
            "?",
          ].map((cell, index) => (
            <span
              key={index}
              className="min-h-[31px] border-b border-r border-chalk-dust px-[7px] py-[7px]"
            >
              {cell}
            </span>
          ))}
        </div>
        <p className="border-t border-chalk-line px-[14px] py-3 text-[0.9375rem] font-semibold leading-tight">
          La lista, rellenada de memoria.
        </p>
      </>
    ),
  },
  {
    y: 90,
    x: 14,
    content: (
      <>
        <p className="border-b border-ochre-line px-[14px] py-2.5 text-[0.8125rem] font-extrabold text-ochre-ink">
          Libreta de cuotas
        </p>
        <div className="min-h-[172px] bg-[repeating-linear-gradient(transparent_0_33px,theme(colors.ochre.line)_33px_34px)] px-4 pb-3 pt-1 text-[1.0625rem] italic leading-[34px] text-ochre-ink">
          <s>Ortega · pagado</s>
          <br />
          Marín · ¿las dos?
          <br />
          Serrano · dice que sí
          <br />
          Gil · preguntar
        </div>
        <p className="border-t border-ochre-line px-[14px] py-3 text-[0.9375rem] font-semibold leading-tight text-ochre-ink">
          Nadie sabe cuánto queda por cobrar.
        </p>
      </>
    ),
  },
  {
    y: -110,
    x: -14,
    content: (
      <>
        <p className="border-b border-chalk-line px-[14px] py-2.5 text-[0.8125rem] font-extrabold text-ramp-600">
          Entrenadoras (9)
        </p>
        <div className="flex min-h-[172px] flex-col gap-[9px] p-[14px]">
          <p className="max-w-[86%] rounded-xl bg-chalk-dust px-[11px] py-2 text-sm leading-tight">
            ¿Quién tiene Base 3 mañana?
          </p>
          <p className="ml-auto max-w-[86%] rounded-xl bg-mat-wash px-[11px] py-2 text-sm leading-tight">
            Yo no puedo, estoy con rítmica
          </p>
          <p className="max-w-[86%] rounded-xl bg-chalk-dust px-[11px] py-2 text-sm leading-tight">
            ¿Alguien?
            <time className="block text-right text-xs text-ramp-500">
              22:14
            </time>
          </p>
        </div>
        <p className="border-t border-chalk-line px-[14px] py-3 text-[0.9375rem] font-semibold leading-tight">
          Los cambios, perdidos entre mensajes.
        </p>
      </>
    ),
  },
  {
    y: 60,
    x: -40,
    content: (
      <>
        <p className="border-b border-chalk-line px-[14px] py-2.5 text-[0.8125rem] font-extrabold text-ramp-600">
          Fichas 2026-27
        </p>
        <div className="flex min-h-[172px] flex-col gap-[7px] bg-chalk-dust px-4 pb-1 pt-4">
          <i className="rounded-sm border border-chalk-line bg-white px-[9px] py-[7px] text-xs not-italic text-ramp-500">
            Autorización · Vera S.
          </i>
          <i className="ml-4 rotate-1 rounded-sm border border-chalk-line bg-white px-[9px] py-[7px] text-xs not-italic text-ramp-500">
            Ficha · Noa P.
          </i>
          <i className="mr-5 -rotate-[1.5deg] rounded-sm border border-chalk-line bg-white px-[9px] py-[7px] text-xs not-italic text-ramp-500">
            Teléfonos familias
          </i>
          <i className="ml-2 rounded-sm border border-chalk-line bg-white px-[9px] py-[7px] text-xs not-italic text-ramp-500">
            Ficha · sin nombre
          </i>
        </div>
        <p className="border-t border-chalk-line px-[14px] py-3 text-[0.9375rem] font-semibold leading-tight">
          El teléfono de una madre, en algún papel.
        </p>
      </>
    ),
  },
];

export function LastNight(): JSX.Element {
  const sectionRef = useRef<HTMLElement>(null);
  const thingRefs = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let ticking = false;
    const update = () => {
      ticking = false;
      const section = sectionRef.current;
      if (!section) return;
      const rect = section.getBoundingClientRect();
      const p = Math.max(
        -1,
        Math.min(
          1,
          (window.innerHeight / 2 - (rect.top + rect.height / 2)) / rect.height
        )
      );
      thingRefs.current.forEach((element, index) => {
        if (!element) return;
        const { x, y } = THINGS[index];
        element.style.setProperty("--y", `${(-p * y).toFixed(1)}px`);
        element.style.setProperty("--x", `${(p * x).toFixed(1)}px`);
      });
    };
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", update);
    update();
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", update);
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      aria-labelledby="last-night-title"
      data-story-label="ANOCHE"
      data-story-time="22:14"
      className="night-field relative overflow-hidden"
    >
      <p
        aria-hidden="true"
        className="ghost-time ghost-time-night right-[-2vw] top-[4%] text-[clamp(11rem,34vw,31rem)]"
      >
        22:14
      </p>
      <div className="relative mx-auto max-w-[1280px] px-[clamp(20px,4vw,56px)] py-[clamp(80px,8vw,116px)] pb-[clamp(64px,6.6vw,96px)]">
        <p className="floor-label mb-[18px] text-[0.8125rem] leading-[1.1rem] text-mat-lane">
          Anoche, en casa
        </p>
        <h2
          id="last-night-title"
          className="font-display font-black uppercase leading-[0.88] tracking-[-0.012em] [font-stretch:64%] [text-wrap:balance] relative max-w-[13ch] text-[clamp(2.75rem,7vw,6.5rem)]"
        >
          Son las 22:14 y sigues{" "}
          <span className="tape-strip">cuadrando la tarde.</span>
        </h2>
        <div
          aria-hidden="true"
          className="relative mt-[clamp(36px,3.6vw,52px)] grid grid-cols-2 items-start gap-[clamp(16px,2.4vw,32px)] lg:grid-cols-4"
        >
          {THINGS.map((thing, index) => (
            <div
              key={thing.x}
              ref={(element) => {
                thingRefs.current[index] = element;
              }}
              data-y={thing.y}
              data-x={thing.x}
              style={{ "--r": "-4deg" } as React.CSSProperties}
              className="min-w-0 rounded-md bg-white text-mat-night shadow-[0_30px_50px_-24px_rgba(0,0,0,0.75),0_0_60px_-20px_rgba(143,180,255,0.35)] will-change-transform [transform:translate3d(var(--x,0),var(--y,0),0)_rotate(var(--r))]"
            >
              {thing.content}
            </div>
          ))}
        </div>
        <p className="font-display font-black uppercase leading-[0.88] tracking-[-0.012em] [font-stretch:64%] [text-wrap:balance] mt-[clamp(48px,5vw,72px)] max-w-[16ch] text-[clamp(1.75rem,4vw,3.5rem)]">
          Cuatro sitios. Y una sola persona que los junta: tú.
        </p>
      </div>
    </section>
  );
}
