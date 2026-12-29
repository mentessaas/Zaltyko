"use client";

import Link from "next/link";
import { useRef, useState, type KeyboardEvent, type RefObject } from "react";

import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import { weekAt, type MacroSeason } from "@/modules/group-season/domain/macro/answers";
import { vaultAt, type Track } from "@/modules/group-season/domain/macro/macro";
import { APPS, type WomensApp } from "@/modules/group-season/domain/macro/programme";
import { APP_WORDS, decimal } from "@/modules/group-season/domain/macro/words";
import { givenRoutine } from "@/modules/group-season/domain/routines/compulsory";
import type { Free } from "@/modules/group-season/domain/routines/elements";
import { markOfTrack } from "@/modules/group-season/domain/routines/marks";
import { isFree } from "@/modules/group-season/domain/routines/rules";
import { changeRoutines, givenOf, isOwn, linesOf, type SavedRoutines } from "@/modules/group-season/domain/routines/saved";
import { round, score } from "@/modules/group-season/domain/routines/score";
import { vaultFig, vaultSkill, vaultsOf, type VaultChoice as Vault } from "@/modules/group-season/domain/routines/start";
import { aboutLevel } from "@/modules/group-season/domain/routines/words";

import { ClubButton } from "../../controls";
import { Cloth, groupVars } from "../../Leotard";
import { PLACE } from "../macro/SessionParts";
import { PlaceIcon } from "../PlaceIcon";
import { SeasonSources, type Source } from "../SeasonSources";
import { FreeRoutine } from "./FreeRoutine";
import { GivenRoutine } from "./GivenRoutine";
import { VaultChoice } from "./VaultChoice";

/** What a group takes to the competition, apparatus by apparatus, and its D: of the group, never of one gymnast by her name. */
export function RoutineScreen({
  season,
  look,
  about,
  today,
  titleRef,
  seasonHref,
  onRoutines,
  onMark,
  onPick,
}: {
  season: MacroSeason;
  look: LeotardLook;
  /** Who they are, in one line. */
  about: string;
  today: string;
  titleRef: RefObject<HTMLHeadingElement>;
  seasonHref: string;
  /** Missing for who cannot change it now. */
  onRoutines?: (routines: SavedRoutines | undefined, pressed: string, said: string) => void;
  onMark?: (track: Track, mark: number) => void;
  /** With the name that it has here. */
  onPick?: (track: Track, fig: string, name?: string) => void;
}) {
  const { answers, plan } = season;
  const { level } = plan.input;
  const week = weekAt(season, today);
  const [app, setApp] = useState<WomensApp>("BB");
  /** Each change of this visit, to undo it. */
  const [changes, setChanges] = useState<Array<{ was: SavedRoutines | undefined; is: SavedRoutines | undefined }>>([]);
  // Only while what is on the screen is hers: if it was not saved, or somebody else has changed it, there is nothing of hers to undo.
  const last = changes.at(-1);
  const undoes = last && JSON.stringify(last.is) === JSON.stringify(answers.routines) ? last : undefined;
  const tabs = useRef<HTMLDivElement>(null);

  const trackOf = (skill: string) => plan.tracks.find(({ id }) => id === skill);
  /** A skill that is not in the plan was of a level before. */
  const markOf = (skill: string) => {
    const track = trackOf(skill);
    return track ? markOfTrack(track, week) : 4;
  };
  const free = isFree(level.id);
  const vaults = vaultsOf(answers);
  const vaultId = free ? vaultFig(answers) : vaults.length > 1 ? (answers.routines?.vault ?? vaultAt(plan, plan.main) ?? "a") : vaults[0]!.id;
  const vault = vaults.find(({ id }) => id === vaultId) ?? vaults[0]!;
  const given = (one: Free) => givenRoutine(answers, one, markOf);
  const dOf = (one: WomensApp) => (one === "VT" ? vault.d : free ? score(level.id, one, linesOf(answers, one)).d : given(one).d);
  const whole = round(APPS.reduce((sum, one) => sum + dOf(one), 0));

  const save = onRoutines
    ? (routines: SavedRoutines | undefined, pressed: string, said: string) => {
        setChanges((all) => [...(undoes ? all : []), { was: answers.routines, is: routines }].slice(-40));
        onRoutines(routines, pressed, said);
      }
    : undefined;
  const undo = () => {
    if (!undoes) return;
    setChanges((all) => all.slice(0, -1));
    onRoutines?.(undoes.was, "undo", "Como estaba.");
  };
  const takeVault = (next: Vault) => {
    if (!free) return save?.(changeRoutines(answers, { vault: next.id as "a" | "b" }), `vault ${next.id}`, `${next.name}.`);
    const track = trackOf(vaultSkill(level)!);
    if (track) onPick?.(track, next.id, next.name);
  };
  const go = (event: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = APPS[(APPS.indexOf(app) + step + APPS.length) % APPS.length]!;
    setApp(next);
    tabs.current?.querySelector<HTMLElement>(`[data-app="${next}"]`)?.focus();
  };
  const own = app !== "VT" && isOwn(answers, app);

  return (
    <div style={groupVars(look)} className="club-scale">
      <style>{"@page { size: A4; margin: 11mm }"}</style>
      <section className="club-edge relative isolate overflow-clip rounded-[26px] bg-group p-5 text-club-paper [--club-focus:#ffffff] sm:p-7 lg:rounded-[30px] lg:p-10 print:rounded-none print:bg-transparent print:p-0 print:text-black">
        <div className="print:hidden">
          <Cloth look={look} />
        </div>
        <h1 ref={titleRef} tabIndex={-1} className="relative max-w-[22ch] text-balance break-words text-[clamp(33px,5vw,60px)] font-bold leading-none outline-none print:max-w-none print:text-2xl">
          {level.name}: {decimal(whole)} de nota D
        </h1>
        <p className="relative mt-3 text-lg print:text-sm">{about}</p>
        <p className="relative print:text-sm">
          Los ejercicios del grupo, y la suma de los cuatro aparatos. RFEG, programa técnico 2027, página {level.page}.
        </p>
        <div ref={tabs} role="tablist" aria-label="Aparatos" onKeyDown={go} className="relative mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4 print:hidden">
          {APPS.map((one) => (
            <button
              key={one}
              type="button"
              role="tab"
              id={`routine-tab-${one}`}
              data-app={one}
              aria-selected={one === app}
              aria-controls="routine-panel"
              tabIndex={one === app ? 0 : -1}
              onClick={() => setApp(one)}
              className="rounded-[16px] border-2 border-club-paper/40 px-4 py-2.5 text-left font-semibold aria-selected:border-club-paper aria-selected:bg-club-paper aria-selected:text-club-paper-ink"
            >
              {APP_WORDS[one]}
              <b className="block font-club-display text-[28px] font-bold leading-tight tabular-nums">{decimal(dOf(one))}</b>
            </button>
          ))}
        </div>
        <div className="relative mt-6 flex flex-wrap gap-2 print:hidden">
          <ClubButton asChild tone="onGroup">
            <Link href={seasonHref}>La temporada</Link>
          </ClubButton>
          <ClubButton tone="ghost" onClick={() => window.print()}>
            Imprimir o guardar en PDF
          </ClubButton>
        </div>
      </section>

      <section id="routine-panel" role="tabpanel" aria-labelledby={`routine-tab-${app}`} className="mt-8 print:mt-4">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <h2 className="flex items-center gap-2.5 text-[28px] font-bold lg:text-[34px] print:text-xl">
            <PlaceIcon place={PLACE[app]} className="h-8 w-8" />
            {APP_WORDS[app]}
          </h2>
          {save ? (
            <div className="flex flex-wrap gap-2 print:hidden">
              <ClubButton tone="soft" className="min-h-11 px-4" data-mark="undo" disabled={!undoes} onClick={undo}>
                Deshacer
              </ClubButton>
              {own ? (
                <ClubButton
                  tone="soft"
                  className="min-h-11 px-4"
                  onClick={() => save(changeRoutines(answers, free ? { app: app as Free, lines: null } : { app: app as Free, given: null }), "undo", "El ejercicio que propone Zaltyko.")}
                >
                  Volver al propuesto
                </ClubButton>
              ) : null}
            </div>
          ) : null}
        </div>
        <ul className="mt-3 flex flex-wrap gap-1.5 text-[15px] leading-snug print:text-xs">
          {aboutLevel(level, app).map((one) => (
            <li key={one} className="rounded-[10px] bg-club-fill px-2.5 py-1">
              {one}
            </li>
          ))}
        </ul>
        {app === "VT" ? (
          <VaultChoice
            vaults={vaults}
            now={vault}
            note={free ? "Es lo que vale el salto en el Código, sin requisitos ni bonificaciones. La temporada entrena el que elijas aquí. Tiene que caer con los pies: si no, vale 0." : "La nota D la fija el programa."}
            onVault={free ? (onPick ? takeVault : undefined) : save ? takeVault : undefined}
          />
        ) : free ? (
          <FreeRoutine
            key={app}
            level={level.id}
            app={app}
            lines={linesOf(answers, app)}
            plan={plan}
            week={week}
            onLines={save ? (lines, pressed, said) => save(changeRoutines(answers, { app, lines }), pressed, said) : undefined}
            onMark={onMark}
          />
        ) : (
          <GivenRoutine
            key={app}
            level={level}
            app={app}
            routine={given(app)}
            saved={givenOf(answers, app)}
            trackOf={trackOf}
            onGiven={save ? (next, pressed, said) => save(changeRoutines(answers, { app, given: next }), pressed, said) : undefined}
            onMark={onMark}
            onPick={onPick}
          />
        )}
      </section>
      <SeasonSources title="De dónde sale la nota" ours={<Ours />} sources={SOURCES} />
    </div>
  );
}

const CODE = "https://www.gymnastics.sport/publicdir/rules/files/en_1.1-%20WAG%20Code%20of%20Points%202024-2028.pdf";
const SOURCES: readonly Source[] = [
  ["Requisitos, bonificaciones, alturas, valor máximo y tiempo.", "", "RFEG, programa técnico 2027, páginas 3 a 14", "https://rfegimnasia.es/wp-content/uploads/2026/11/GAF_PROGRAMA-TECNICO_2027-14oct.pdf#page=3"],
  ["Cómo se cuenta la nota D: los 8 elementos, los enlaces y la salida.", "", "Código FIG 2025-2028, secciones 7 y 10 a 13", `${CODE}#page=22`],
  ["El ejercicio corto júnior.", "Es el que pide la RFEG de Base 6 a 10.", "Código FIG, página 182", `${CODE}#page=182`],
  ["Qué es una línea acrobática y cuál es la salida en suelo.", "", "FIG, Help Desk de agosto de 2026, páginas 90 a 92", "https://www.gymnastics.sport/rules/"],
];
/** What no document gives. */
function Ours() {
  return (
    <ul className="mt-2 grid gap-2">
      <li>Los ejercicios que proponemos: qué elementos llevan y en qué orden.</li>
      <li>El recorrido por el suelo y las pasadas de la barra, que solo son una guía para verlo de un vistazo.</li>
      <li>Qué cambio va primero en lo que sube la nota. Pesamos cuánto suma y cuánto pide, no si le va bien a una gimnasta.</li>
      <li>Qué elemento va antes de cada uno, y cuál entra cuando otro no está listo.</li>
      <li>Qué enlaza con qué: por la banda, la posición y la presa en paralelas, y por el sentido en suelo y barra.</li>
    </ul>
  );
}
