"use client";

import { Check } from "lucide-react";
import { ChalkTally } from "@/components/mat/ChalkTally";
import { cn } from "@/lib/utils";
import { useStory } from "./StoryProvider";
import { achievedCount, readyToPass } from "./story-state";
import { AppHead, PhoneFrame, PhoneTabbar } from "./devices";

export function LevelsPiece(): JSX.Element {
  const { state, dispatch } = useStory();
  const count = achievedCount(state);
  const canPass = readyToPass(state);
  const passed = state.levelPassedOn !== null;
  const pass = () => {
    const dateLabel = new Intl.DateTimeFormat("es-ES", {
      dateStyle: "long",
    }).format(new Date());
    dispatch({ type: "pass_level", dateLabel });
  };
  return (
    <div className="flex min-w-0 flex-col items-center justify-center lg:flex-row">
      <PhoneFrame>
        <div
          aria-hidden="true"
          className="flex h-[30px] items-center justify-center bg-mat-deep before:h-[18px] before:w-[78px] before:rounded-xl before:bg-mat-night"
        />
        <AppHead
          title="Vera S."
          right={
            <span className="font-display text-[1.625rem] font-black leading-none tabular text-white [font-stretch:64%]">
              {count}/4
            </span>
          }
          sub={
            <span aria-live="polite">
              {passed
                ? "Nivel 2 · superado"
                : `Nivel 2 · ${canPass ? "Listo para pasar de nivel." : `${count}/4 obligatorios`}`}
            </span>
          }
        />
        <ul className="bg-white">
          {state.elements.map((element) => (
            <li key={element.id} className="border-b border-chalk-line">
              <button
                type="button"
                aria-pressed={element.achieved}
                onClick={() =>
                  dispatch({ type: "toggle_element", elementId: element.id })
                }
                className="flex min-h-[58px] w-full items-center gap-3 px-4 py-3 text-left hover:bg-mat-wash"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded-sm border-2",
                    element.achieved
                      ? "border-mat bg-mat text-white"
                      : "border-ramp-400"
                  )}
                >
                  {element.achieved && (
                    <Check aria-hidden="true" className="h-4 w-4" />
                  )}
                </span>
                <span className="min-w-0 text-[0.9375rem] font-semibold leading-tight">
                  {element.name}
                  <small className="mt-1 block text-xs font-medium text-ramp-500">
                    {element.achieved ? "Conseguido" : "En progreso"} ·
                    obligatorio
                  </small>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div className="px-[18px] py-4">
          <button
            type="button"
            disabled={!canPass}
            onClick={pass}
            className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-mat px-[18px] text-[0.9375rem] font-extrabold text-white transition-colors hover:bg-mat-deep disabled:cursor-not-allowed disabled:bg-chalk-dust disabled:text-ramp-500"
          >
            {passed ? "Nivel 2 superado" : "Pasar de nivel"}
          </button>
          <p aria-live="polite" className="mt-2 text-xs text-ramp-500">
            {passed
              ? "Ya puedes imprimir el diploma."
              : canPass
                ? "Listo para pasar de nivel."
                : "Se activa con todos los obligatorios conseguidos."}
          </p>
        </div>
        <PhoneTabbar
          items={["Hoy", "Lista", "Niveles", "Más"]}
          active="Niveles"
        />
      </PhoneFrame>
      {passed && (
        <div className="diploma-land relative z-[3] -mt-10 w-[300px] max-w-full flex-none border border-chalk-line bg-white px-[22px] py-[26px] text-center shadow-[0_40px_60px_-30px_rgba(11,20,48,0.6)] outline-double outline-[3px] outline-offset-[-12px] outline-mat [transform:rotate(4deg)] lg:-ml-14 lg:mt-0">
          <p className="font-display text-[2.25rem] font-black uppercase leading-[0.88] text-mat [font-stretch:64%]">
            Diploma de nivel
          </p>
          <p className="mt-2 text-[0.9375rem] text-ramp-600">Se otorga a</p>
          <strong className="mt-3 block font-display text-[2rem] font-black uppercase leading-none text-mat-night [font-stretch:64%]">
            Vera S.
          </strong>
          <p className="mt-3 text-sm text-ramp-600">
            por superar el nivel «Nivel 2» de GAF · Progresión general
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
            {state.levelPassedOn}
          </p>
        </div>
      )}
    </div>
  );
}
