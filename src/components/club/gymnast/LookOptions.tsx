"use client";

import { type ReactNode, useEffect, useState } from "react";

import type { Leotard } from "@/lib/club-ui/design";
import {
  BOWS, type CoachLook, FACES, GLASSES, type GymnastLook, HAIR_COLORS, HAIR_STYLES, SKIN_TONES,
} from "@/lib/gymnast-avatar/look";
import { cn } from "@/lib/utils";

import type { AnyLook, Picture, Stage } from "./useGymnast";

const any = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
const anyHead = () => ({
  hair: any(HAIR_STYLES).id,
  hairColor: any(HAIR_COLORS).id,
  skin: any(SKIN_TONES).id,
  glasses: any(GLASSES).id,
});
export const anyLook = (shape: string): GymnastLook => ({ ...anyHead(), bow: shape === "singlet" ? "no" : any(BOWS).id });
/** A surprise, and still the same woman or man. */
export const anyCoachLook = (body: CoachLook["body"]): CoachLook => ({
  ...anyHead(),
  body,
  face: any(body === "hombre" ? (["lisa", "barba"] as const) : (["pestanas", "lisa"] as const)),
});

export const chosen =
  "aria-pressed:shadow-[0_0_0_3px_var(--club-ink)] forced-colors:aria-pressed:outline forced-colors:aria-pressed:outline-[3px] [--club-focus-offset:5px]";

export function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section role="group" aria-label={title} className="grid gap-2.5">
      <h2 className="text-xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Dots({ options, value, onChoose }: {
  options: ReadonlyArray<{ id: string; name: string; value: string }>;
  value: string;
  onChoose: (id: string) => void;
}) {
  return (
    <div className="grid grid-cols-8 gap-1.5 sm:gap-2.5">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-label={option.name}
          title={option.name}
          aria-pressed={option.id === value}
          onClick={() => onChoose(option.id)}
          className={cn("relative aspect-square min-h-9 w-full rounded-full after:absolute after:-inset-[7px] after:content-[''] border-4 border-club-bg shadow-[0_0_0_1px_var(--club-soft)] [forced-color-adjust:none]", chosen)}
          style={{ background: option.value }}
        />
      ))}
    </div>
  );
}

/** Each way of wearing it, seen on her. */
function Tries({ options, value, pictures = {}, onChoose, className }: {
  options: ReadonlyArray<{ id: string; name: string }>;
  value: string;
  pictures?: Record<string, string>;
  onChoose: (id: string) => void;
  className: string;
}) {
  return (
    <div className={cn("grid gap-2", className)}>
      {options.map(({ id, name }) => (
        <button
          key={id}
          type="button"
          aria-pressed={id === value}
          onClick={() => onChoose(id)}
          className={cn("grid content-start overflow-clip rounded-2xl bg-club-fill pb-2 text-center text-[15px] font-semibold leading-tight", chosen)}
        >
          <span className="mb-1.5 block aspect-square bg-[color-mix(in_srgb,var(--group-light),#fff_38%)]">
            {pictures[id] ? (
              // A picture made here, a moment ago: there is nothing to fetch or to optimise.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={pictures[id]} alt="" className="block h-full w-full" />
            ) : null}
          </span>
          {name}
        </button>
      ))}
    </div>
  );
}

/** What is chosen: hair, skin, glasses, and a bow or the face of a grown-up. The leotard is the one of the group. */
export function LookOptions<Look extends AnyLook>({ stage, look, leotard, onChange }: {
  stage: Stage;
  look: Look;
  leotard: Leotard;
  onChange: (look: Look) => void;
}) {
  const [pictures, setPictures] = useState<Record<string, Record<string, string>>>({});
  const { picture, forgetPictures } = stage;
  const here = stage.state === "here";
  useEffect(() => {
    if (!here) return;
    forgetPictures();
    const take = (group: string, id: string, worn: AnyLook, how: Picture) =>
      picture(worn, leotard, 200, how, (source) =>
        setPictures((had) => ({ ...had, [group]: { ...had[group], [id]: source } }))
      );
    for (const { id } of HAIR_STYLES) take("hair", id, { ...look, hair: id }, { pose: "quieta", closeUp: 0.94, yaw: 1.02 });
    for (const { id } of GLASSES) take("glasses", id, { ...look, glasses: id }, { pose: "quieta", closeUp: 0.94, yaw: 0.22 });
    if ("face" in look) for (const { id } of FACES) take("face", id, { ...look, face: id }, { pose: "quieta", closeUp: 0.94, yaw: 0.22 });
    else for (const { id } of BOWS) take("bow", id, { ...look, bow: id }, { pose: "quieta", closeUp: 0.94, yaw: 0.22 });
  }, [here, look, leotard, picture, forgetPictures]);
  const set = (what: keyof GymnastLook | keyof CoachLook) => (id: string) => onChange({ ...look, [what]: id } as Look);

  return (
    <>
      <Part title="Peinado">
        <Tries options={HAIR_STYLES} value={look.hair} pictures={pictures.hair} onChoose={set("hair")} className="grid-cols-4" />
      </Part>
      <Part title="Color de pelo">
        <Dots options={HAIR_COLORS} value={look.hairColor} onChoose={set("hairColor")} />
      </Part>
      <Part title="Piel">
        <Dots options={SKIN_TONES} value={look.skin} onChoose={set("skin")} />
      </Part>
      <div className={cn("grid gap-7 sm:gap-4", "face" in look ? "sm:grid-cols-2" : "sm:grid-cols-[3fr_2fr]")}>
        <Part title="Gafas">
          <Tries options={GLASSES} value={look.glasses} pictures={pictures.glasses} onChoose={set("glasses")} className="grid-cols-3" />
        </Part>
        {"face" in look ? (
          <Part title="Cara">
            <Tries options={FACES} value={look.face} pictures={pictures.face} onChoose={set("face")} className="grid-cols-3" />
          </Part>
        ) : (
          <Part title="Lazo">
            <Tries options={BOWS} value={look.bow} pictures={pictures.bow} onChoose={set("bow")} className="grid-cols-3 sm:grid-cols-2" />
          </Part>
        )}
      </div>
    </>
  );
}
