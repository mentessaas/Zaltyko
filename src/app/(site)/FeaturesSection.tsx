"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import {
  ESSENTIAL_FEATURES,
  IMPLEMENTED_HIGHLIGHTS,
} from "@/lib/launch/essential-public-catalog";
import { cn } from "@/lib/utils";
import { StoryProvider } from "./mat/story/StoryProvider";
import { ClubBoardDevice } from "./mat/story/ClubBoard";
import { CoachPiece } from "./mat/story/CoachPiece";
import { FamilyPhone } from "./mat/story/FamilyPhone";
import { FeesPiece } from "./mat/story/FeesPiece";
import { GymnastCard } from "./mat/story/GymnastCard";
import { ImportPiece } from "./mat/story/ImportPiece";
import { LevelsPiece } from "./mat/story/LevelsPiece";
import { RollCallPhone } from "./mat/story/RollCall";
import { WeekSchedule } from "./mat/story/WeekSchedule";

const attendance = ESSENTIAL_FEATURES.find((item) => item.id === "asistencia")!;
const schedule = ESSENTIAL_FEATURES.find((item) => item.id === "clases")!;
const gymnast = ESSENTIAL_FEATURES.find((item) => item.id === "gimnastas")!;
const fees = ESSENTIAL_FEATURES.find((item) => item.id === "billing")!;
const summary = ESSENTIAL_FEATURES.find((item) => item.id === "resumen")!;
const levels = IMPLEMENTED_HIGHLIGHTS.find((item) => item.id === "niveles")!;
const families = IMPLEMENTED_HIGHLIGHTS.find((item) => item.id === "familias")!;
const coaches = IMPLEMENTED_HIGHLIGHTS.find((item) => item.id === "equipo")!;
const importation = IMPLEMENTED_HIGHLIGHTS.find(
  (item) => item.id === "importacion"
)!;

const MODULES = [
  { id: "asistencia", label: "Asistencia" },
  { id: "clases", label: "Grupos y clases" },
  { id: "gimnastas", label: "Gimnastas y familias" },
  { id: "cuotas", label: "Cuotas" },
  { id: "resumen", label: "Resumen" },
  { id: "niveles", label: "Niveles y diplomas" },
  { id: "familias", label: "Familias" },
  { id: "equipo", label: "Entrenadoras" },
  { id: "excel", label: "Excel" },
  { id: "y-mas", label: "Y además" },
] as const;

type CatalogCopy = {
  title: string;
  text: string;
  features?: readonly string[];
};

const MODULE_CONTENT: readonly {
  id: string;
  label: string;
  copy: CatalogCopy;
  piece: JSX.Element;
  /** The board is too wide for half a column: copy on top, device below. */
  wide?: true;
}[] = [
  {
    id: "asistencia",
    label: "Asistencia",
    copy: {
      title: attendance.title,
      text: attendance.impact,
      features: attendance.features,
    },
    piece: <RollCallPhone />,
  },
  {
    id: "clases",
    label: "Grupos y clases",
    copy: {
      title: schedule.title,
      text: schedule.impact,
      features: schedule.features,
    },
    piece: <WeekSchedule />,
  },
  {
    id: "gimnastas",
    label: "Gimnastas y familias",
    copy: {
      title: gymnast.title,
      text: gymnast.impact,
      features: gymnast.features,
    },
    piece: <GymnastCard />,
  },
  {
    id: "cuotas",
    label: "Cuotas",
    copy: { title: fees.title, text: fees.impact, features: fees.features },
    piece: <FeesPiece />,
  },
  {
    id: "resumen",
    label: "Resumen",
    copy: {
      title: summary.title,
      text: summary.impact,
      features: summary.features,
    },
    piece: <ClubBoardDevice className="w-full" />,
    wide: true,
  },
  {
    id: "niveles",
    label: "Niveles y diplomas",
    copy: { title: levels.title, text: levels.text },
    piece: <LevelsPiece />,
  },
  {
    id: "familias",
    label: "Familias",
    copy: { title: families.title, text: families.text },
    piece: <FamilyPhone />,
  },
  {
    id: "equipo",
    label: "Entrenadoras",
    copy: { title: coaches.title, text: coaches.text },
    piece: <CoachPiece />,
  },
  {
    id: "excel",
    label: "Excel",
    copy: { title: importation.title, text: importation.text },
    piece: <ImportPiece />,
  },
];

const OTHER_HIGHLIGHTS = IMPLEMENTED_HIGHLIGHTS.filter(
  (item) => !["niveles", "familias", "equipo", "importacion"].includes(item.id)
);

function FeaturesContent(): JSX.Element {
  const [activeModule, setActiveModule] = useState<string>(MODULES[0].id);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActiveModule(entry.target.id);
        }
      },
      { rootMargin: "-45% 0px -50% 0px" }
    );

    for (const moduleEntry of MODULES) {
      const section = document.getElementById(moduleEntry.id);
      if (section) observer.observe(section);
    }

    return () => observer.disconnect();
  }, []);

  return (
    <>
      <nav
        aria-label="Módulos"
        className="sticky top-16 z-20 border-b border-chalk-line bg-chalk/95 backdrop-blur"
      >
        <div className="relative mx-auto max-w-[1280px] px-[clamp(20px,4vw,56px)]">
          <div className="flex gap-1 overflow-x-auto py-2 [scrollbar-width:none]">
            {MODULES.map((module) => (
              <a
                key={module.id}
                href={`#${module.id}`}
                aria-current={activeModule === module.id ? "true" : undefined}
                className={`inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-md px-3 text-sm font-bold ${
                  activeModule === module.id
                    ? "bg-mat text-white"
                    : "text-ramp-600 hover:bg-mat-wash"
                }`}
              >
                {module.label}
              </a>
            ))}
          </div>
        </div>
      </nav>

      {MODULE_CONTENT.map((moduleEntry, index) => (
        <section
          key={moduleEntry.id}
          id={moduleEntry.id}
          aria-labelledby={`${moduleEntry.id}-title`}
          data-module-section
          className={cn(
            "scroll-mt-32 border-b border-chalk-line",
            index % 2 === 0 ? "chalk-field" : "bg-white"
          )}
        >
          <div
            className={cn(
              "relative mx-auto grid max-w-[1280px] min-w-0 items-center",
              "gap-[clamp(32px,6vw,96px)] px-[clamp(20px,4vw,56px)]",
              "py-[clamp(56px,6.2vw,90px)]",
              !moduleEntry.wide && "lg:grid-cols-2"
            )}
          >
            <div
              className={cn(
                "min-w-0",
                index % 2 === 1 && !moduleEntry.wide && "lg:order-2"
              )}
            >
              <p className="floor-label mb-4 text-[0.8125rem] leading-[1.1rem] text-mat">
                {moduleEntry.label}
              </p>
              <h2
                id={`${moduleEntry.id}-title`}
                className={cn(
                  "font-display text-[clamp(2.25rem,4.6vw,4.25rem)]",
                  "font-black uppercase leading-[0.88] text-mat-night",
                  "[font-stretch:64%] [text-wrap:balance]"
                )}
              >
                {moduleEntry.copy.title}
              </h2>
              <p className="mt-6 max-w-[32rem] text-[1.125rem] leading-relaxed text-ramp-600">
                {moduleEntry.copy.text}
              </p>
              {moduleEntry.copy.features ? (
                <ul className="mt-6 border-t-[3px] border-mat-night">
                  {moduleEntry.copy.features.map((feature) => (
                    <li
                      key={feature}
                      className="flex gap-3 border-b border-chalk-line py-3 text-[0.9375rem]"
                    >
                      <Check
                        aria-hidden="true"
                        className="h-5 w-5 shrink-0 text-mat"
                      />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            <div className="flex min-w-0 justify-center">
              {moduleEntry.piece}
            </div>
          </div>
        </section>
      ))}

      <section
        id="y-mas"
        aria-labelledby="y-mas-title"
        data-module-section
        className="scroll-mt-32 border-b border-chalk-line bg-white"
      >
        <div
          className={cn(
            "relative mx-auto max-w-[1280px] px-[clamp(20px,4vw,56px)]",
            "py-[clamp(56px,6.2vw,90px)]"
          )}
        >
          <p className="floor-label mb-4 text-[0.8125rem] leading-[1.1rem] text-mat">
            Y además
          </p>
          <h2
            id="y-mas-title"
            className={cn(
              "font-display text-[clamp(2.25rem,4.6vw,4.25rem)]",
              "font-black uppercase leading-[0.88] text-mat-night",
              "[font-stretch:64%] [text-wrap:balance]"
            )}
          >
            Y además
          </h2>
          <div className="mt-9 grid gap-x-12 border-t-[3px] border-mat-night lg:grid-cols-2">
            {OTHER_HIGHLIGHTS.map((item) => (
              <div key={item.id} className="border-b border-chalk-line py-5">
                <h3 className="text-lg font-bold text-mat-night">
                  {item.title}
                </h3>
                <p className="mt-2 leading-relaxed text-ramp-600">
                  {item.text}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

export default function FeaturesSection(): JSX.Element {
  return (
    <StoryProvider>
      <FeaturesContent />
    </StoryProvider>
  );
}
