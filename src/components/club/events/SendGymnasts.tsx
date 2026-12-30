"use client";

import { useId, useMemo, useRef, useState } from "react";

import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import { cn } from "@/lib/utils";
import type { JoinedEvent as Joined } from "@/modules/club-events/application/joined";
import {
  categoryFor,
  CLUB_ENTRIES_MAX,
  DATA_CONFIRM_VERSION,
  fits,
  NAMES_DAYS,
} from "@/modules/club-events/domain/club-event";

import { teamWords } from "@/modules/club-events/domain/competition";

import { ClubDialog } from "../ClubDialog";
import { ClubButton, GroupChip } from "../controls";
import { Cloth, groupVars, Leotard } from "../Leotard";
import { fieldClass } from "../schedule/fields";
import {
  categoryText,
  EVENT_LOOKS,
  gymnasts as gymnastsText,
  organiserText,
} from "./words";

interface Pick {
  categoryId: string;
  /** Written by hand, only when her file has no date of birth. */
  year: string;
  /** Her year gives only one category: it is said, and the list opens when she asks for it. */
  asks: boolean;
}
const search = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Two steps: who goes, and the exact lines that will be sent, before the first name leaves the club. */
export function SendGymnasts({
  clubName,
  event,
  looks,
  onSend,
  onClose,
}: {
  clubName: string;
  event: Joined;
  /** The leotard of each group, by its id. */
  looks: Record<string, LeotardLook>;
  onSend: (
    body: {
      confirm: { version: string; organiser: string } | null;
      coachId: string | null;
      team: string | null;

      gymnasts: {
        athleteId: string;
        categoryId: string;
        birthYear: number | null;
      }[];
    },
    count: number
  ) => Promise<string | null>;
  onClose: () => void;
}) {
  const { categories, coaches, poster } = event;
  // Whoever is in every category already has nowhere else to go.
  const gymnasts = event.gymnasts.filter(
    ({ inside }) => inside.length < categories.length
  );
  const free = (one: Joined["gymnasts"][number]) =>
    categories.filter(({ id }) => !one.inside.includes(id));
  const look = EVENT_LOOKS[poster.kind];
  /** A team of artistic adds scores; a group of rhythmic is one routine. */
  const team_ = teamWords(poster.discipline);
  const [step, setStep] = useState<"who" | "check">("who");
  const [picked, setPicked] = useState<ReadonlyMap<string, Pick>>(new Map());
  const [group, setGroup] = useState<string | null>(null);
  const [words, setWords] = useState("");
  const [coachId, setCoachId] = useState("");
  const [team, setTeam] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [wrong, setWrong] = useState<string | null>(null);
  const alert = useRef<HTMLParagraphElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const find = useId();
  const coach = useId();
  const together = useId();
  const agree = useId();

  const groups = useMemo(
    () =>
      [
        ...new Map(
          gymnasts.flatMap(({ groups }) =>
            groups.map((one) => [one.id, one] as const)
          )
        ).values(),
      ].sort((a, b) => a.name.localeCompare(b.name, "es", { numeric: true })),
    [gymnasts]
  );
  const shown = gymnasts.filter(
    (one) =>
      (!group || one.groups.some(({ id }) => id === group)) &&
      (!words.trim() || search(one.name).includes(search(words.trim())))
  );
  const chosen = gymnasts.filter(({ id }) => picked.has(id));
  const left = Math.min(
    CLUB_ENTRIES_MAX - event.entries.length,
    (poster.clubPlaces ?? CLUB_ENTRIES_MAX) - event.going
  );
  const startOf = (one: Joined["gymnasts"][number]): Pick => {
    const open = free(one);
    const only =
      categoryFor(open, one.birthYear) ??
      (open.length === 1 ? open[0]!.id : "");
    return { categoryId: only, year: "", asks: !only };
  };
  const put = (id: string, change: Pick | null) =>
    setPicked((now) => {
      const next = new Map(now);
      if (change) next.set(id, change);
      else next.delete(id);
      return next;
    });
  const yearOf = (one: (typeof gymnasts)[number]) =>
    one.birthYear ??
    (/^(19|20)\d\d$/.test(picked.get(one.id)?.year ?? "")
      ? Number(picked.get(one.id)!.year)
      : null);

  /** Also shows her which one, however long the list is. */
  const fail = (text: string, field: string | null = null) => {
    setError(text);
    setWrong(field);
    requestAnimationFrame(() => {
      const box = field
        ? alert.current
            ?.closest("dialog")
            ?.querySelector<HTMLElement>(`[name="${field}"]`)
        : null;
      if (!box) return alert.current?.focus();
      box.focus();
      box.scrollIntoView?.({ block: "center" });
    });
  };
  const move = (to: typeof step) => {
    setError("");
    setWrong(null);
    setStep(to);
    requestAnimationFrame(() => {
      heading.current?.focus();
      heading.current?.closest("dialog")?.scrollTo?.({ top: 0 });
    });
  };
  const next = () => {
    if (!chosen.length) return fail("Toca los nombres de quien va.");
    if (chosen.filter(({ inside }) => !inside.length).length > left)
      return fail(
        left > 0
          ? `Podéis llevar ${left} más como mucho: cada club, ${poster.clubPlaces ?? CLUB_ENTRIES_MAX}.`
          : `Ya lleváis el máximo de cada club, ${poster.clubPlaces ?? CLUB_ENTRIES_MAX}.`
      );
    // She may be looking at one group only: the ones that lack something have to be there to be seen.
    const show = (text: string, field: string) => {
      setGroup(null);
      setWords("");
      fail(text, field);
    };
    const year = chosen.find((one) => !yearOf(one));
    if (year)
      return show(
        `Falta el año de nacimiento de ${year.name}.`,
        `year-${year.id}`
      );
    const category = chosen.find(({ id }) => !picked.get(id)!.categoryId);
    if (category)
      return show(
        `Elige la categoría de ${category.name}.`,
        `category-${category.id}`
      );
    move("check");
  };
  const send = async () => {
    if (busy) return;
    if (!event.confirmed && !agreed)
      return fail("Marca la casilla para poder mandarlo.");
    setBusy(true);
    setError("");
    const why = await onSend(
      {
        confirm: event.confirmed
          ? null
          : { version: DATA_CONFIRM_VERSION, organiser: poster.organiser },
        coachId: coachId || null,
        team: team.trim() || null,
        gymnasts: chosen.map((one) => ({
          athleteId: one.id,
          categoryId: picked.get(one.id)!.categoryId,
          birthYear: one.birthYear ? null : yearOf(one),
        })),
      },
      chosen.length
    );
    if (!why) return;
    setBusy(false);
    fail(why);
  };
  const coachName = coaches.find(({ id }) => id === coachId)?.name;

  return (
    <ClubDialog
      open
      keep
      label="Apuntar gimnastas"
      onClose={onClose}
      className="w-[min(760px,calc(100%-24px))]"
    >
      <div
        style={groupVars(look)}
        className="relative isolate flex items-start justify-between gap-3 overflow-clip bg-group p-5 text-club-paper [--club-focus:#ffffff] sm:p-7"
      >
        <Cloth look={look} />
        <h2
          ref={heading}
          tabIndex={-1}
          className="relative text-[28px] font-bold leading-tight outline-none lg:text-[34px]"
        >
          {step === "who" ? "¿Quiénes van?" : "Esto es lo que se manda"}
        </h2>
        <ClubButton tone="onGroup" className="relative" onClick={onClose}>
          Cerrar
        </ClubButton>
      </div>

      {step === "who" ? (
        <div
          style={groupVars(look)}
          className="grid grid-cols-[minmax(0,1fr)] gap-5 p-5 sm:p-7"
        >
          {gymnasts.length ? (
            <>
              {gymnasts.length > 12 ? (
                <div className="grid gap-1">
                  <label htmlFor={find} className="font-semibold">
                    Buscar
                  </label>
                  <input
                    id={find}
                    type="search"
                    value={words}
                    onChange={(changed) => setWords(changed.target.value)}
                    className={fieldClass}
                  />
                </div>
              ) : null}
              {groups.length > 1 ? (
                <div
                  role="group"
                  aria-label="Grupo"
                  className="flex flex-wrap gap-1.5"
                >
                  <GroupChip
                    name="Todo el club"
                    pressed={!group}
                    onClick={() => setGroup(null)}
                  />
                  {groups.map(({ id, name }) => (
                    <GroupChip
                      key={id}
                      name={name}
                      look={looks[id]}
                      pressed={group === id}
                      onClick={() => setGroup(group === id ? null : id)}
                    />
                  ))}
                </div>
              ) : null}
              <ul className="grid gap-2">
                {shown.map((one) => {
                  const pick = picked.get(one.id);
                  const year = yearOf(one);
                  const category = categories.find(
                    ({ id }) => id === pick?.categoryId
                  );
                  return (
                    <li
                      key={one.id}
                      className={cn(
                        "rounded-[18px]",
                        pick ? "club-absent" : "bg-club-fill"
                      )}
                    >
                      <button
                        type="button"
                        aria-pressed={Boolean(pick)}
                        onClick={() => {
                          setError("");
                          put(one.id, pick ? null : startOf(one));
                        }}
                        className="grid min-h-14 w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-[18px] px-4 py-2.5 text-left"
                      >
                        <Leotard
                          look={looks[one.groups[0]?.id ?? ""] ?? look}
                          name={one.name}
                          className="w-9"
                        />
                        <span className="min-w-0">
                          <b className="block break-words font-semibold leading-tight">
                            {one.name}
                          </b>
                          <span className="text-[15px] leading-snug text-club-soft">
                            {[
                              one.birthYear ?? "Sin fecha de nacimiento",
                              ...one.groups.map(({ name }) => name),
                              ...(one.inside.length
                                ? [
                                    `ya va en ${one.inside
                                      .map(
                                        (id) =>
                                          categories.find(
                                            (category) => category.id === id
                                          )?.name
                                      )
                                      .filter(Boolean)
                                      .join(" y ")}`,
                                  ]
                                : []),
                            ].join(", ")}
                          </span>
                        </span>
                        {pick ? <b className="font-semibold">Va</b> : null}
                      </button>
                      {pick ? (
                        <div className="flex flex-wrap items-end gap-3 px-4 pb-3 [--club-fill:var(--club-bg)]">
                          {one.birthYear ? null : (
                            <label className="grid gap-1 text-[15px] font-semibold">
                              Año en que nació
                              <input
                                inputMode="numeric"
                                maxLength={4}
                                value={pick.year}
                                name={`year-${one.id}`}
                                aria-invalid={
                                  wrong === `year-${one.id}` || undefined
                                }
                                onChange={(changed) => {
                                  const written = changed.target.value.replace(
                                    /\D/g,
                                    ""
                                  );
                                  // Her year chooses the category, as the one of her file does.
                                  const only =
                                    written.length === 4
                                      ? categoryFor(free(one), Number(written))
                                      : null;
                                  put(one.id, {
                                    ...pick,
                                    year: written,
                                    ...(only
                                      ? { categoryId: only, asks: false }
                                      : {}),
                                  });
                                }}
                                className={cn(fieldClass, "w-28")}
                              />
                            </label>
                          )}
                          {!pick.asks && categories.length > 1 ? (
                            <p className="flex flex-wrap items-center gap-x-3">
                              {category?.name}
                              <button
                                type="button"
                                aria-label={`Cambiar la categoría de ${one.name}`}
                                onClick={() =>
                                  put(one.id, { ...pick, asks: true })
                                }
                                className="min-h-11 font-semibold underline underline-offset-4"
                              >
                                Cambiar
                              </button>
                            </p>
                          ) : null}
                          {pick.asks ? (
                            <label className="grid min-w-0 flex-1 basis-56 gap-1 text-[15px] font-semibold">
                              Categoría
                              <select
                                name={`category-${one.id}`}
                                aria-invalid={
                                  wrong === `category-${one.id}` || undefined
                                }
                                value={pick.categoryId}
                                onChange={(changed) =>
                                  put(one.id, {
                                    ...pick,
                                    categoryId: changed.target.value,
                                  })
                                }
                                className={fieldClass}
                              >
                                <option value="">Elige una</option>
                                {free(one).map((option) => (
                                  <option key={option.id} value={option.id}>
                                    {categoryText(option)}
                                  </option>
                                ))}
                              </select>
                            </label>
                          ) : null}
                          {category && year && !fits(category, year) ? (
                            <p className="basis-full font-semibold text-club-due">
                              Por su año, esta no es su categoría. Puedes mandar
                              su nombre igual y que lo decida quien organiza.
                            </p>
                          ) : null}
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
              {shown.length ? null : (
                <p>
                  No hay nadie que se llame así
                  {group
                    ? ` en ${groups.find(({ id }) => id === group)?.name}`
                    : ""}
                  .
                </p>
              )}
            </>
          ) : (
            <p>
              {event.entries.length
                ? "Ya está apuntada toda vuestra lista."
                : "Todavía no hay nadie en vuestra lista. Empieza por «Gimnastas», en el menú."}
            </p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 p-5 sm:p-7">
          <p>
            {event.own ? (
              "Van a la lista de vuestro evento."
            ) : (
              <>
                Lo recibe <b>{organiserText(poster)}</b>, para «{poster.title}». Nada
                más sale de {clubName}.
              </>
            )}
          </p>
          {event.abroad ? (
            <p className="rounded-[18px] bg-club-fill p-4">
              {poster.organiserCountry
                ? "Ese club está fuera de la Unión Europea."
                : "No sabemos en qué país está ese club: pregúntaselo."}{" "}
              {poster.organiserCountry
                ? "Antes de mandar los nombres, comprueba que la ley te lo permite."
                : "Si es fuera de la Unión Europea, comprueba antes que la ley te permite mandar los nombres."}
            </p>
          ) : null}
          <ul className="rounded-[18px] bg-club-fill px-4 py-1">
            {chosen.map((one) => (
              <li
                key={one.id}
                className="grid gap-x-4 border-b border-club-line py-2.5 last:border-0 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]"
              >
                <b className="min-w-0 break-words font-semibold">
                  {one.name}, {yearOf(one)}
                </b>
                <span className="min-w-0 break-words text-club-soft">
                  {
                    categories.find(
                      ({ id }) => id === picked.get(one.id)!.categoryId
                    )?.name
                  }
                  {coachName ? `, con ${coachName}` : ""}
                </span>
              </li>
            ))}
          </ul>
          {coaches.length ? (
            <div className="grid gap-1">
              <label htmlFor={coach} className="font-semibold">
                ¿Quién va con el grupo?
              </label>
              <select
                id={coach}
                value={coachId}
                onChange={(changed) => setCoachId(changed.target.value)}
                className={fieldClass}
              >
                <option value="">Sin decirlo todavía</option>
                {coaches.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          {chosen.length > 1 || poster.discipline ? (
            <div className="grid gap-1">
              <label htmlFor={together} className="font-semibold">
                {team_.question}
              </label>
              <input
                id={together}
                value={team}
                maxLength={60}
                onChange={(changed) => setTeam(changed.target.value)}
                className={fieldClass}
                aria-describedby={`${together}-hint`}
              />
              <p id={`${together}-hint`} className="text-[15px] text-club-soft">
                {team_.hint}
              </p>
            </div>
          ) : null}
          {event.confirmed ? null : (
            <label
              htmlFor={agree}
              className="grid cursor-pointer grid-cols-[28px_minmax(0,1fr)] gap-3 rounded-[18px] bg-club-fill p-4"
            >
              <input
                id={agree}
                type="checkbox"
                checked={agreed}
                onChange={(changed) => setAgreed(changed.target.checked)}
                className="mt-0.5 h-6 w-6 accent-[var(--club-go)]"
              />
              <span>
                {event.own
                  ? "Las familias saben que van a este evento y que su nombre estará en la lista."
                  : `Las familias saben que van a este evento y que ${clubName} da estos datos a ${poster.organiser}, que los usa solo para organizarlo.`}{" "}
                En Zaltyko se borran {NAMES_DAYS} días después.
              </span>
            </label>
          )}
        </div>
      )}

      <div className="sticky bottom-0 grid gap-2 border-t border-club-line bg-club-bg px-5 py-3 sm:px-7">
        <p
          ref={alert}
          role="alert"
          tabIndex={-1}
          className="font-semibold text-club-due outline-none empty:hidden"
        >
          {error}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {step === "who" ? (
            <ClubButton disabled={!gymnasts.length} onClick={next}>
              {chosen.length
                ? `Seguir con ${gymnastsText(chosen.length)}`
                : "Seguir"}
            </ClubButton>
          ) : (
            <>
              <ClubButton disabled={busy} onClick={() => void send()}>
                {busy
                  ? "Un momento…"
                  : chosen.length === 1
                    ? "Mandar 1 nombre"
                    : `Mandar ${chosen.length} nombres`}
              </ClubButton>
              <ClubButton
                tone="ghost"
                disabled={busy}
                onClick={() => move("who")}
              >
                Volver
              </ClubButton>
            </>
          )}
        </div>
      </div>
    </ClubDialog>
  );
}
