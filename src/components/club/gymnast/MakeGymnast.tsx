"use client";

import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";

import { LEOTARD_COLORS, LEOTARD_CUTS, type Leotard as LeotardLook } from "@/lib/club-ui/design";
import { drawCard } from "@/lib/gymnast-avatar/card";
import type { Move } from "@/lib/gymnast-avatar/gymnast";
import {
  BOWS,
  FIRST_LOOK,
  GLASSES,
  type GymnastLook,
  HAIR_COLORS,
  HAIR_STYLES,
  readLook,
  SKIN_TONES,
} from "@/lib/gymnast-avatar/look";
import { cn } from "@/lib/utils";

import { ClubButton, LeotardPicker } from "../controls";
import { Cloth, groupVars } from "../Leotard";
import { webWidth } from "../web/WebFrame";
import { type Picture, useGymnast } from "./useGymnast";

const onStage = "min-h-11 rounded-full px-4 text-[15px]";
const KEPT = "zaltyko:mi-gimnasta";
const ADDRESS = "zaltyko.com/crea-tu-gimnasta";
const MOVES: Array<[Move, string]> = [["mortal", "Mortal"], ["rueda", "Rueda"], ["pirueta", "Pirueta"]];
const FIRST_LEOTARD: LeotardLook = { color: LEOTARD_COLORS[6], cut: LEOTARD_CUTS[1], shape: "leotard" };
type Step = "empezada" | "terminada" | "guardada";

/**
 * Three words and nothing else leave the phone: how many begin, end and keep one.
 * They are told once each time the page is opened. Remembering it for longer would
 * mean keeping something on the phone only to count.
 */
const tell = (step: Step) =>
  void fetch("/api/public/gimnasta", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ step }),
    credentials: "omit",
    keepalive: true,
  }).catch(() => undefined);

function readKept(): { look: GymnastLook; leotard: LeotardLook } | null {
  try {
    const kept = JSON.parse(localStorage.getItem(KEPT) ?? "null") as Record<string, unknown> | null;
    const look = readLook(kept?.look);
    if (!look) return null;
    return {
      look,
      leotard: {
        ...FIRST_LEOTARD,
        color: LEOTARD_COLORS.find(({ id }) => id === kept?.color) ?? FIRST_LEOTARD.color,
        cut: LEOTARD_CUTS.find(({ id }) => id === kept?.cut) ?? FIRST_LEOTARD.cut,
      },
    };
  } catch {
    return null;
  }
}

const any = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
const chosen =
  "aria-pressed:shadow-[0_0_0_3px_var(--club-ink)] forced-colors:aria-pressed:outline forced-colors:aria-pressed:outline-[3px] [--club-focus-offset:5px]";

function Part({ title, children }: { title: string; children: ReactNode }) {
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
          className={cn("aspect-square min-h-9 w-full rounded-full border-4 border-club-bg shadow-[0_0_0_1px_var(--club-soft)] [forced-color-adjust:none]", chosen)}
          style={{ background: option.value }}
        />
      ))}
    </div>
  );
}

/** Each way of wearing it, seen on her. */
function Tries({ options, value, pictures, onChoose, className }: {
  options: ReadonlyArray<{ id: string; name: string }>;
  value: string;
  pictures: Record<string, string>;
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

/** A girl makes her gymnast: no account, no name, and nothing about her leaves the phone. */
export function MakeGymnast({ title, lede }: { title: string; lede: string }) {
  const place = useRef<HTMLDivElement>(null);
  const [look, setLook] = useState<GymnastLook>(FIRST_LOOK);
  const [leotard, setLeotard] = useState(FIRST_LEOTARD);
  const [pictures, setPictures] = useState<Record<string, Record<string, string>>>({});
  const [near, setNear] = useState(false);
  const [resting, setResting] = useState(false);
  const [card, setCard] = useState<{ file: File; source: string } | null>(null);
  const [said, setSaid] = useState("");
  const told = useRef(new Set<Step>());
  const { state, busy, calm, gymnast, picture, forgetPictures } = useGymnast(place, look, leotard);
  const here = state === "here";

  const once = useCallback((step: Step) => {
    if (told.current.has(step)) return;
    told.current.add(step);
    tell(step);
  }, []);

  useEffect(() => {
    const kept = readKept();
    if (!kept) return;
    setLook(kept.look);
    setLeotard(kept.leotard);
  }, []);

  const change = useCallback((next: { look?: GymnastLook; leotard?: LeotardLook }, close = false) => {
    const now = { look: next.look ?? look, leotard: next.leotard ?? leotard };
    setLook(now.look);
    setLeotard(now.leotard);
    setCard(null);
    setSaid("");
    setNear(close);
    once("empezada");
    try {
      localStorage.setItem(KEPT, JSON.stringify({ look: now.look, color: now.leotard.color.id, cut: now.leotard.cut.id }));
    } catch {
      // A private window keeps nothing: she can go on.
    }
  }, [look, leotard, once]);
  const set = <K extends keyof GymnastLook>(what: K) => (id: string) => change({ look: { ...look, [what]: id } as GymnastLook }, true);

  useEffect(() => gymnast.current?.closeUp(near ? 0.9 : 0), [near, here, gymnast]);
  // After a choice her face stays near for a while, and then she is seen whole.
  useEffect(() => {
    if (!near) return;
    const timer = window.setTimeout(() => setNear(false), 5000);
    return () => window.clearTimeout(timer);
  }, [near, look]);

  useEffect(() => {
    if (!here) return;
    forgetPictures();
    const take = (group: string, id: string, worn: GymnastLook, how: Picture) =>
      picture(worn, leotard, 200, how, (source) =>
        setPictures((had) => ({ ...had, [group]: { ...had[group], [id]: source } }))
      );
    for (const { id } of HAIR_STYLES) take("hair", id, { ...look, hair: id }, { pose: "quieta", closeUp: 0.94, yaw: 1.02 });
    for (const { id } of GLASSES) take("glasses", id, { ...look, glasses: id }, { pose: "quieta", closeUp: 0.94, yaw: 0.22 });
    for (const { id } of BOWS) take("bow", id, { ...look, bow: id }, { pose: "quieta", closeUp: 0.94, yaw: 0.22 });
  }, [here, look, leotard, picture, forgetPictures]);

  const finish = () =>
    picture(look, leotard, 1060, { pose: "celebra" }, (source) => {
      drawCard(source, leotard, ADDRESS)
        .then((blob) => {
          setCard({ file: new File([blob], "mi-gimnasta.png", { type: "image/png" }), source: URL.createObjectURL(blob) });
          setSaid("");
          once("empezada");
          once("terminada");
        })
        .catch(() => setSaid("No hemos podido hacer la imagen. Inténtalo otra vez."));
    });
  const cardAt = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!card) return;
    cardAt.current?.focus({ preventScroll: true });
    cardAt.current?.scrollIntoView({ block: "center" });
    return () => URL.revokeObjectURL(card.source);
  }, [card]);

  const canShare = Boolean(card && typeof navigator !== "undefined" && navigator.canShare?.({ files: [card.file] }));
  const share = async () => {
    if (!card) return;
    try {
      await navigator.share({ files: [card.file], text: `Esta es mi gimnasta. Haz la tuya en https://${ADDRESS}` });
      once("guardada");
    } catch (error) {
      // Closing the sheet of the phone is a change of mind, not a failure.
      if ((error as Error).name !== "AbortError") setSaid("Tu móvil no ha podido compartirla. Guárdala y mándala desde tus fotos.");
    }
  };
  const forget = () => {
    try {
      localStorage.removeItem(KEPT);
    } catch {
      // There was nothing kept.
    }
    setLook(FIRST_LOOK);
    setLeotard(FIRST_LEOTARD);
    setCard(null);
    setSaid("Borrada de este móvil.");
  };

  return (
    <div style={groupVars(leotard)}>
      {/* On a phone the wall goes on behind her, so its drawing begins there. */}
      <section
        aria-labelledby="crea-title"
        className="club-sunny relative isolate overflow-clip max-lg:[&>.club-cloth]:hidden"
      >
        <Cloth look={leotard} />
        <div className={cn(webWidth, "relative pb-4 pt-24 sm:pt-28 lg:pb-7")}>
          <h1 id="crea-title" className="max-w-[18ch] text-balance text-[clamp(40px,6vw,76px)] font-bold !leading-[0.98]">
            {title}
          </h1>
          <p className="mt-3 max-w-[46ch] text-lg">{lede}</p>
        </div>
      </section>

      <div className={cn(webWidth, "grid gap-7 pb-14 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:items-start lg:gap-10 lg:pt-8")}>
        {/* When the menu of the site comes back, she makes room for it. */}
        <div
          className={cn(
            "top-0 z-10 -mx-4 transition-[top] duration-200 motion-reduce:transition-none sm:-mx-7 lg:sticky lg:top-6 lg:mx-0 [body:has(header.fixed)_&]:top-[72px] lg:[body:has(header.fixed)_&]:top-[84px]",
            !card && "sticky"
          )}
        >
          <div className="club-sunny relative isolate h-[min(52svh,460px)] overflow-clip rounded-b-[28px] max-lg:[&>.club-cloth]:[mask-image:linear-gradient(transparent,#000_34%)] lg:h-[min(80svh,720px)] lg:rounded-[28px]">
            <Cloth look={leotard} />
            <div ref={place} className="absolute inset-x-0 bottom-[58px] top-2 cursor-grab active:cursor-grabbing" />
            {here ? null : (
              <p role="status" className="absolute inset-0 grid place-items-center px-8 text-center text-lg font-semibold">
                {state === "coming"
                  ? "Preparando a tu gimnasta…"
                  : state === "lost"
                    ? "Tu gimnasta no ha llegado. Mira si tienes conexión y vuelve a cargar la página."
                    : "Este navegador no puede enseñar la gimnasta en 3D. Prueba con otro o desde otro móvil."}
              </p>
            )}
            {here ? (
              <>
                <div role="group" aria-label="Cómo verla" className="pointer-events-none absolute inset-x-2 bottom-[62px] flex items-end gap-1.5 *:pointer-events-auto lg:inset-x-3">
                  <div className="mr-auto grid justify-items-start gap-1.5">
                    {calm ? null : (
                      <ClubButton
                        tone="onGroup"
                        className={onStage}
                        onClick={() => {
                          gymnast.current?.rest(!resting);
                          setResting(!resting);
                        }}
                      >
                        {resting ? "Seguir" : "Parar"}
                      </ClubButton>
                    )}
                    <ClubButton tone="onGroup" className={onStage} onClick={() => gymnast.current?.turn(Math.PI / 4, true)}>
                      Girarla
                    </ClubButton>
                  </div>
                  <ClubButton tone="onGroup" className={onStage} onClick={() => setNear(!near)}>
                    {near ? "Verla entera" : "Ver la cara"}
                  </ClubButton>
                </div>
                <div role="group" aria-label="Que haga un elemento" className="absolute inset-x-2 bottom-2.5 flex justify-center gap-1.5">
                  {MOVES.map(([move, name]) => (
                    <ClubButton
                      key={move}
                      tone="onGroup"
                      // Not `disabled`: the focus would be lost while she moves.
                      aria-disabled={busy}
                      className={cn(onStage, "aria-disabled:opacity-55")}
                      onClick={() => {
                        if (busy) return;
                        setNear(false);
                        gymnast.current?.play(move);
                      }}
                    >
                      {name}
                    </ClubButton>
                  ))}
                </div>
              </>
            ) : null}
          </div>
        </div>

        {/* On a phone she stays on top: what gets the focus stops below her. */}
        <div className="grid min-w-0 gap-7 max-lg:[&_:is(button,a)]:scroll-mt-[calc(min(52svh,460px)+84px)]">
          <Part title="Peinado">
            <Tries options={HAIR_STYLES} value={look.hair} pictures={pictures.hair ?? {}} onChoose={set("hair")} className="grid-cols-4" />
          </Part>
          <Part title="Color de pelo">
            <Dots options={HAIR_COLORS} value={look.hairColor} onChoose={set("hairColor")} />
          </Part>
          <Part title="Piel">
            <Dots options={SKIN_TONES} value={look.skin} onChoose={set("skin")} />
          </Part>
          <div className="grid gap-7 sm:grid-cols-[3fr_2fr] sm:gap-4">
            <Part title="Gafas">
              <Tries options={GLASSES} value={look.glasses} pictures={pictures.glasses ?? {}} onChoose={set("glasses")} className="grid-cols-3" />
            </Part>
            <Part title="Lazo">
              <Tries options={BOWS} value={look.bow} pictures={pictures.bow ?? {}} onChoose={set("bow")} className="grid-cols-3 sm:grid-cols-2" />
            </Part>
          </div>
          <Part title="El maillot de tu club">
            <LeotardPicker look={leotard} onChange={(next) => change({ leotard: next })} />
          </Part>

          <div className="flex flex-wrap gap-2">
            <ClubButton
              tone="soft"
              className="min-h-14"
              disabled={!here}
              onClick={() =>
                change(
                  {
                    look: { hair: any(HAIR_STYLES).id, hairColor: any(HAIR_COLORS).id, skin: any(SKIN_TONES).id, glasses: any(GLASSES).id, bow: any(BOWS).id },
                    leotard: { ...leotard, color: any(LEOTARD_COLORS), cut: any(LEOTARD_CUTS) },
                  },
                  true
                )
              }
            >
              Sorpréndeme
            </ClubButton>
            <ClubButton className="min-h-14 flex-1 px-6 text-lg" disabled={!here} onClick={finish}>
              ¡Ya está!
            </ClubButton>
          </div>

          {card ? (
            <div ref={cardAt} tabIndex={-1} role="group" aria-label="Tu gimnasta, lista para compartir" className="grid gap-4 rounded-[28px] bg-club-fill p-4 sm:grid-cols-[minmax(0,220px)_minmax(0,1fr)] sm:items-center sm:p-5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={card.source} alt="Tarjeta con tu gimnasta celebrando" width={1080} height={1350} className="block h-auto w-full rounded-[18px]" />
              <div className="grid gap-3">
                <h2 className="text-2xl font-bold">Lista para enseñarla</h2>
                <p>Mándala al grupo de tu club. No lleva tu nombre.</p>
                {canShare ? (
                  <ClubButton className="min-h-14 text-lg" onClick={share}>
                    Compartir
                  </ClubButton>
                ) : null}
                <ClubButton asChild tone={canShare ? "onGroup" : "go"} className="min-h-14">
                  <a href={card.source} download="mi-gimnasta.png" onClick={() => once("guardada")}>
                    Guardar la imagen
                  </a>
                </ClubButton>
                <p className="text-[15px] text-club-soft">Si tienes menos de 14 años, compártela con tu madre o tu padre.</p>
              </div>
            </div>
          ) : null}
          <p role="status" className="empty:sr-only">
            {said}
          </p>
          <p className="text-[15px] text-club-soft">
            No te pedimos nombre ni correo. Tu gimnasta se guarda solo en este móvil.{" "}
            <button type="button" onClick={forget} className="min-h-11 font-semibold underline underline-offset-4">
              Borrarla
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
