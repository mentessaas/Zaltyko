"use client";

import { useMemo, useState } from "react";
import { Check } from "lucide-react";
import { ChalkTally } from "@/components/mat/ChalkTally";
import { cn } from "@/lib/utils";
import {
  AppHead,
  PhoneFrame,
  PhoneTabbar,
} from "@/app/(site)/mat/story/devices";

const APPARATUS = [
  "Manos libres",
  "Cuerda",
  "Aro",
  "Pelota",
  "Mazas",
  "Cinta",
] as const;
const ELEMENTS = [
  {
    id: "ml-1",
    apparatus: "Manos libres",
    name: "Equilibrio en relevé con la pierna libre adelante",
  },
  { id: "ml-2", apparatus: "Manos libres", name: "Giro de 360° en relevé" },
  {
    id: "aro-1",
    apparatus: "Aro",
    name: "Rodamiento del aro por el suelo y recogida",
  },
  {
    id: "aro-2",
    apparatus: "Aro",
    name: "Lanzamiento pequeño y recogida con una mano",
  },
  { id: "pel-1", apparatus: "Pelota", name: "Bote y recogida con una mano" },
  {
    id: "pel-2",
    apparatus: "Pelota",
    name: "Rodamiento de la pelota por los brazos",
  },
] as const;

export function RhythmicLevelPiece(): JSX.Element {
  const [apparatus, setApparatus] = useState<string>("Aro");
  const [achieved, setAchieved] = useState<Set<string>>(
    () => new Set(["ml-1", "ml-2", "pel-1"])
  );
  const [passedOn, setPassedOn] = useState<string | null>(null);
  const count = achieved.size;
  const visible = useMemo(
    () => ELEMENTS.filter((element) => element.apparatus === apparatus),
    [apparatus]
  );
  const toggle = (id: string) =>
    setAchieved((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const pass = () =>
    setPassedOn(
      new Intl.DateTimeFormat("es-ES", { dateStyle: "long" }).format(new Date())
    );
  return (
    <div className="flex min-w-0 flex-col items-center justify-center lg:flex-row">
      <PhoneFrame className="w-full max-w-[304px]">
        <div
          aria-hidden="true"
          className="flex h-[30px] items-center justify-center bg-mat-deep before:h-[18px] before:w-[78px] before:rounded-xl before:bg-mat-night"
        />
        <AppHead
          title="Nivel Escuela"
          right={
            <span className="font-display text-[1.625rem] font-black leading-none tabular text-white [font-stretch:64%]">
              {count}/6
            </span>
          }
          sub="Ejemplo con datos ficticios · elementos escritos por la academia"
        />
        <div className="overflow-x-auto bg-white px-3 py-3">
          <div className="flex flex-wrap gap-2">
            {APPARATUS.map((item) => {
              const size = ELEMENTS.filter(
                (element) => element.apparatus === item
              ).length;
              const done = ELEMENTS.filter(
                (element) =>
                  element.apparatus === item && achieved.has(element.id)
              ).length;
              return (
                <button
                  key={item}
                  type="button"
                  aria-pressed={apparatus === item}
                  onClick={() => setApparatus(item)}
                  className={cn(
                    "inline-flex min-h-11 items-center gap-1 rounded-full border px-3 text-sm font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-mat",
                    apparatus === item
                      ? "border-mat bg-mat text-white"
                      : "border-chalk-line"
                  )}
                >
                  {item}
                  {size ? (
                    <small>
                      {done}/{size}
                    </small>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
        {visible.length ? (
          <ul className="bg-white">
            {visible.map((element) => {
              const done = achieved.has(element.id);
              return (
                <li key={element.id} className="border-b border-chalk-line">
                  <button
                    type="button"
                    aria-pressed={done}
                    onClick={() => toggle(element.id)}
                    className="flex min-h-[58px] w-full items-center gap-3 px-4 py-3 text-left hover:bg-mat-wash focus-visible:outline focus-visible:outline-2 focus-visible:outline-mat"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "flex h-5 w-5 shrink-0 items-center justify-center rounded-sm border-2",
                        done
                          ? "border-mat bg-mat text-white"
                          : "border-ramp-400"
                      )}
                    >
                      {done ? (
                        <Check aria-hidden="true" className="h-4 w-4" />
                      ) : null}
                    </span>
                    <span className="min-w-0 text-[0.9375rem] font-semibold leading-tight">
                      {element.name}
                      <small className="mt-1 block text-xs font-medium text-ramp-500">
                        {done ? "Conseguido" : "En progreso"} · obligatorio
                      </small>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="bg-white px-4 py-5 text-sm text-ramp-600">
            Este nivel no tiene elementos de {apparatus}. Tú decides qué
            aparatos entran.
          </p>
        )}
        <div className="px-[18px] py-4">
          <button
            type="button"
            disabled={count !== 6}
            onClick={pass}
            className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-mat px-[18px] text-[0.9375rem] font-extrabold text-white hover:bg-mat-deep focus-visible:outline focus-visible:outline-2 focus-visible:outline-mat disabled:cursor-not-allowed disabled:bg-chalk-dust disabled:text-ramp-500"
          >
            {passedOn ? "Nivel Escuela superado" : "Pasar de nivel"}
          </button>
          <p aria-live="polite" className="mt-2 text-xs text-ramp-500">
            {passedOn
              ? "Ya puedes imprimir el diploma."
              : count === 6
                ? "Listo para pasar de nivel."
                : "Se activa con todos los obligatorios conseguidos."}
          </p>
        </div>
        <PhoneTabbar
          items={["Hoy", "Lista", "Niveles", "Más"]}
          active="Niveles"
        />
      </PhoneFrame>
      {passedOn ? (
        <div className="diploma-land relative z-[3] -mt-10 w-[300px] max-w-full flex-none border border-chalk-line bg-white px-[22px] py-[26px] text-center shadow-[0_40px_60px_-30px_rgba(11,20,48,0.6)] outline-double outline-[3px] outline-offset-[-12px] outline-mat [transform:rotate(4deg)] lg:-ml-14 lg:mt-0">
          <p className="font-display text-[2.25rem] font-black uppercase leading-[0.88] text-mat [font-stretch:64%]">
            Diploma de nivel
          </p>
          <p className="mt-2 text-[0.9375rem] text-ramp-600">Se otorga a</p>
          <strong className="mt-3 block font-display text-[2rem] font-black uppercase leading-none text-mat-night [font-stretch:64%]">
            Lucía M.
          </strong>
          <p className="mt-3 text-sm text-ramp-600">
            por superar el nivel «Escuela» de rítmica
          </p>
          <ChalkTally
            count={5}
            max={5}
            className="mx-auto mt-3 h-[34px] text-mat"
            label="Diploma conseguido"
          />
          <p className="mt-2 text-sm text-ramp-600">
            Club Demo Cinta Azul
            <br />
            {passedOn}
          </p>
        </div>
      ) : null}
    </div>
  );
}
