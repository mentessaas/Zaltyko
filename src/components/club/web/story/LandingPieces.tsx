import type { ReactNode } from "react";

import { LIBRARY_SAMPLE } from "@/app/(site)/landings/library-sample";
import { ElementSymbol } from "@/components/element-library/ElementSymbol";
import { cn } from "@/lib/utils";

import { card, eases, type PieceProps, soft, Tick } from "./ScenePieces";

const line = "flex min-h-[48px] items-center gap-3 border-t border-[#e2e2ed]";
const entry = (key: string) => LIBRARY_SAMPLE.find((item) => item.key === key)!;

const TYPED = "rondada";
const FOUND = [entry("vt_ro_bwd_tuck"), entry("bb_mount_roundoff_flicflac_to_stand")];
const OTHER = entry("ub_glide_kip_lb");

/** Looking for an element: the word gets written and what does not match goes. Real entries of the library. */
export function LibraryScene({ step }: PieceProps) {
  const word = TYPED.slice(0, [0, 2, 4, 7][step] ?? TYPED.length);
  return (
    <div className={card}>
      <p className="flex min-h-11 items-center rounded-[14px] bg-[#f1f1f7] px-4 font-semibold">
        {word || <span className="font-normal text-[#5a5f80]">Buscar un elemento</span>}
        <span className="ml-0.5 h-5 w-0.5 bg-[#161a3a]" />
      </p>
      {[...FOUND, OTHER].map((item, index) => (
        <p
          key={item.key}
          className={cn(
            line,
            eases,
            item === OTHER && word.length > 2 && "opacity-0",
            // Two are enough to see it on a phone.
            index === 1 && "max-sm:hidden"
          )}
          style={{ borderTopWidth: index ? undefined : 0 }}
        >
          <span className="min-w-0 flex-1 leading-tight">
            <b className="block truncate font-semibold">{item.shortName}</b>
            <span className={soft}>{item.apparatus}</span>
          </span>
          <b className="grid h-9 min-w-9 place-items-center rounded-full bg-[#161a3a] px-2 font-club-display text-white">
            {item.value}
          </b>
        </p>
      ))}
    </div>
  );
}

const SCRIPT = [
  { ...entry("bb_mount_leap_to_arabesque"), minutes: 15 },
  { ...entry("bb_mount_roundoff_flicflac_to_stand"), minutes: 20 },
  { ...entry("fx_stride_leap_change_to_wolf"), minutes: 25 },
];

export function ScriptScene({ step }: PieceProps) {
  return (
    <div className={card}>
      <p className="font-semibold">Martes a las 17:30, barra y suelo</p>
      <div className="mt-1">
        {SCRIPT.map(({ key, shortName, apparatus, minutes }, index) => {
          const done = index < step;
          return (
            <p key={key} className={cn(line, index === 1 && "max-sm:hidden")}>
              <span
                className={cn(
                  "grid h-7 w-7 shrink-0 place-items-center rounded-full text-white",
                  eases,
                  done ? "bg-[#08754a]" : "bg-[#e4e4ef]"
                )}
              >
                {done ? <Tick /> : null}
              </span>
              <span className="min-w-0 flex-1 leading-tight">
                <b className="block truncate font-semibold">{shortName}</b>
                <span className={soft}>{apparatus}</span>
              </span>
              <span className={soft}>{minutes} min</span>
            </p>
          );
        })}
      </div>
    </div>
  );
}

/** Real entries of the rhythmic library, one of each family: `tests/club-web.test.tsx` holds them to the data. */
export const BODY_SAMPLE = [
  { key: "rgj_stag", shortName: "Corza", family: "Saltos", value: "0,20" },
  { key: "rgb_attitude", shortName: "Equilibrio en attitude", family: "Equilibrios", value: "0,20" },
  { key: "rgr_fouette_passe", shortName: "Giro fouetté en passé", family: "Rotaciones", value: "0,10" },
] as const;

/** One of each family comes in with what a judge writes for it. */
export function BodyScene({ step }: PieceProps) {
  return (
    <div className={cn(card, "!py-1.5")}>
      {BODY_SAMPLE.map(({ key, shortName, family, value }, index) => (
        <p key={key} className={cn(line, "min-h-[72px] first:border-0")}>
          <span className={cn("grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-[#f1f1f7]", eases, index > step && "scale-75 opacity-0")}>
            <ElementSymbol elementKey={key} className="h-11 w-11 text-[#161a3a]" />
          </span>
          <span className="min-w-0 flex-1 leading-tight">
            <b className="block truncate font-semibold">{shortName}</b>
            <span className={soft}>{family}</span>
          </span>
          <b className="grid h-9 place-items-center rounded-full bg-[#161a3a] px-3 font-club-display text-white">{value}</b>
        </p>
      ))}
    </div>
  );
}

/** Drawn with the same line: what each one is, at a glance. */
const APPARATUS: readonly (readonly [string, ReactNode])[] = [
  [
    "Manos libres",
    <path key="0" d="M12 7.5v7M12 14.5L8 21M12 14.5l4 6.5M4 5l8 4 8-4M12 5.2a1.6 1.6 0 100-3.2 1.6 1.6 0 000 3.2z" />,
  ],
  ["Cuerda", <path key="1" d="M4 4v3M20 4v3M4 7c0 18 16 18 16 0" />],
  ["Aro", <circle key="2" cx="12" cy="12" r="9" />],
  ["Pelota", <circle key="3" cx="12" cy="12" r="6.5" fill="currentColor" />],
  [
    "Mazas",
    <path key="4" d="M5 4l6 11M19 4l-6 11M11 15a2 2 0 11-3.6 2 2 2 0 013.6-2zM13 15a2 2 0 103.6 2 2 2 0 00-3.6-2z" />,
  ],
  ["Cinta", <path key="5" d="M3 3l6 6M9 9c6-3 8 2 4 4s-6 5-1 6 9-3 9-6" />],
];

export function ApparatusScene({ step }: PieceProps) {
  return (
    <div className={cn(card, "grid grid-cols-3 gap-2")}>
      {APPARATUS.map(([name, drawing], index) => (
        <span
          key={name}
          className={cn(
            "grid min-h-[84px] content-center justify-items-center gap-1.5 rounded-2xl text-[15px] font-semibold",
            eases,
            index < step ? "bg-[#6a3bd6] text-white" : "bg-[#f1f1f7] text-[#5a5f80]"
          )}
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="h-8 w-8 fill-none stroke-current"
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {drawing}
          </svg>
          {name}
        </span>
      ))}
    </div>
  );
}

const ROWS = [
  ["Aina Bosch", "Entra en Mini", true],
  ["Gina Salvat", "Entra en Base 3", true],
  ["Aina Bosch", "Repetida, no se crea", false],
  ["Iris Camps", "Falta su fecha", false],
] as const;

/** The preview of the import: each row says what will happen to it. */
export function PreviewScene({ step }: PieceProps) {
  return (
    <div className={cn(card, "!py-1.5")}>
      {ROWS.map(([name, what, good], index) => {
        const read = index < step;
        return (
          <p key={index} className={cn(line, "min-h-[42px] justify-between first:border-0")}>
            <span className={cn(read && "font-semibold")}>{name}</span>
            <span
              className={cn(
                "rounded-full px-3 py-1 text-[15px] font-semibold",
                eases,
                good ? "bg-[#d9f5e6] text-[#075f3d]" : "bg-[#ffe1cc] text-[#8a3000]",
                !read && "translate-x-4 opacity-0"
              )}
            >
              {what}
            </span>
          </p>
        );
      })}
    </div>
  );
}

interface Place {
  name: string;
  /** Hours from the first one. */
  away: number;
}

/** The same instant in each place, and the classes that begin at its own hour. */
function Clocks({ step, places, from }: PieceProps & { places: readonly Place[]; from: number }) {
  return (
    <div className={card}>
      {places.map(({ name, away }) => {
        const minute = from + step * 30 + away * 60;
        const turn = (minute / 720) * 360;
        return (
          <p key={name} className={cn(line, "min-h-[54px] first:border-0")}>
            <svg viewBox="0 0 40 40" aria-hidden="true" className="h-10 w-10 shrink-0">
              <circle cx="20" cy="20" r="18" className="fill-[#f1f1f7]" />
              {[
                [turn, 9, 4],
                [turn * 12, 14, 2.6],
              ].map(([angle, reach, width]) => (
                <line
                  key={reach}
                  x1="20"
                  y1="20"
                  x2="20"
                  y2={20 - reach!}
                  strokeWidth={width}
                  strokeLinecap="round"
                  className="stroke-[#161a3a] transition-transform duration-500 ease-out [transform-box:view-box] motion-reduce:transition-none"
                  style={{ transform: `rotate(${angle}deg)`, transformOrigin: "20px 20px" }}
                />
              ))}
            </svg>
            <b className="flex-1 font-semibold">{name}</b>
            <span className="font-club-display text-[28px] font-extrabold tabular-nums leading-none">
              {Math.floor(minute / 60)}:{String(minute % 60).padStart(2, "0")}
            </span>
          </p>
        );
      })}
    </div>
  );
}
const SPAIN = [
  { name: "Málaga", away: 0 },
  { name: "Las Palmas", away: -1 },
];
/** In December, as everything else in these examples. */
const MEXICO = [
  { name: "Tijuana", away: 0 },
  { name: "Ciudad de México", away: 2 },
  { name: "Cancún", away: 3 },
];
export const SpainClocks = ({ step }: PieceProps) => <Clocks step={step} places={SPAIN} from={16 * 60} />;
export const MexicoClocks = ({ step }: PieceProps) => <Clocks step={step} places={MEXICO} from={15 * 60} />;

/** The ladder of levels that can be loaded: ten for women, five for men. */
export function RfegScene({ step }: PieceProps) {
  return (
    <div className={card}>
      <div className="flex h-[92px] items-end gap-1">
        {Array.from({ length: 10 }, (_, index) => {
          const up = index < step * 2;
          return (
            <span
              key={index}
              className={cn(
                "grid flex-1 items-end justify-center rounded-lg pb-1.5 font-club-display font-bold",
                "transition-[height,background-color,color] duration-500 [transition-timing-function:cubic-bezier(0.2,0.9,0.25,1)] motion-reduce:transition-none",
                up ? "bg-[#6a3bd6] text-white" : "bg-[#e4e4ef] text-[#5a5f80]"
              )}
              style={{ height: `${up ? 37 + index * 7 : 32}%` }}
            >
              {index + 1}
            </span>
          );
        })}
      </div>
      <p className="mt-3 font-semibold">Femenina, de Base 1 a Base 10</p>
      <p className={soft}>Una copia tuya, que puedes cambiar</p>
    </div>
  );
}
