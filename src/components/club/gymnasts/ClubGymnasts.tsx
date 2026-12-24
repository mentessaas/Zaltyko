"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";

import { clubRequest, errorText, GYMNASTS_CHANGED } from "@/lib/club-ui/request";
import { useAddress } from "@/lib/club-ui/use-address";
import { cn } from "@/lib/utils";
import type { AthleteList, AthleteListItem } from "@/modules/owner-directory/application/list-athletes";

import { AttendanceDots } from "../attendance";
import { ClubDialog } from "../ClubDialog";
import { EmptyStage } from "../EmptyStage";
import { ClubIcon } from "../ClubIcon";
import { ClubButton, GroupChip } from "../controls";
import { Leotard } from "../Leotard";
import { AddGymnast } from "./AddGymnast";
import { ageOf, GYMNASTS_PAGE, lastMarks, money } from "./facts";
import { GroupPicker } from "./GroupPicker";
import { GymnastRecord, type RecordScope } from "./GymnastRecord";

export interface ClubGymnastsProps {
  scope: RecordScope;
  /** The list for the filters in the address, read with the page. */
  initial: AthleteList;
  /** For who works one site at a time and has several. */
  sites: Array<{ id: string; name: string }>;
}

/** The pages one after another, without repeating somebody who moved between them. */
const joinPages = (one: AthleteList, next: AthleteList): AthleteList => ({
  ...next,
  items: [...one.items, ...next.items.filter((item) => !one.items.some((known) => known.athleteId === item.athleteId))],
});

const filtersOf = (params: URLSearchParams) => ({
  q: params.get("q") ?? "",
  groupId: params.get("groupId"),
  archived: params.get("status") === "archived",
});

/** Answers what was asked: "6 gimnastas en Conjunto", "Nadie con «zzz»". */
function headingOf({ total, groups }: AthleteList, { q, groupId, archived }: ReturnType<typeof filtersOf>): string {
  const group = groups.find((item) => item.groupId === groupId)?.name;
  const filter = `${groupId === "none" ? " sin grupo" : group ? ` en ${group}` : ""}${q ? ` con «${q}»` : ""}`;
  if (total === 0 && filter) return `Nadie${filter}`;
  const [one, many] = archived ? ["ficha archivada", "fichas archivadas"] : ["gimnasta", "gimnastas"];
  return `${total} ${total === 1 ? one : many}${filter}`;
}

export function ClubGymnasts({ scope, initial, sites }: ClubGymnastsProps) {
  const [params, change] = useAddress();
  const { q, groupId, archived } = filtersOf(params);
  const openId = params.get("athleteId");
  // What is typed goes to the address when the hand stops, not with every letter.
  const [text, setText] = useState(q);
  useEffect(() => {
    if (text.trim() === q) return;
    const timer = window.setTimeout(() => change({ q: text.trim() || null }), 250);
    return () => window.clearTimeout(timer);
    // Only what is typed starts the clock.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  const [seenQ, setSeenQ] = useState(q);
  if (seenQ !== q) {
    // Changed from outside: the general search, or "Ver todas".
    setSeenQ(q);
    if (text.trim() !== q) setText(q);
  }
  const query = new URLSearchParams({ organizationId: scope.organizationId, pageSize: String(GYMNASTS_PAGE) });
  if (scope.locationId) query.set("locationId", scope.locationId);
  if (q) query.set("q", q);
  if (groupId) query.set("groupId", groupId);
  if (archived) query.set("status", "archived");
  const wanted = query.toString();

  // The page brought the first list; from then on each filter asks for its own.
  const [read, setRead] = useState<{ wanted: string; list: AthleteList }>({ wanted, list: initial });
  const [failure, setFailure] = useState<{ wanted: string; text: string } | null>(null);
  const [version, setVersion] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const { list } = read;
  const waiting = read.wanted !== wanted;
  const failed = failure?.wanted === wanted ? failure.text : "";
  const pages = useRef(1);

  useEffect(() => {
    if (!waiting && version === 0) return;
    const controller = new AbortController();
    // The same filter again, after adding somebody: as many pages as were open.
    const count = waiting ? 1 : pages.current;
    const page = (number: number) =>
      clubRequest<AthleteList>(`/api/v1/owner/athletes?${wanted}${number > 1 ? `&page=${number}` : ""}`, {
        signal: controller.signal,
      });
    Promise.all(Array.from({ length: count }, (_, index) => page(index + 1)))
      .then((lists) => {
        pages.current = count;
        setFailure(null);
        setRead({ wanted, list: lists.reduce(joinPages) });
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setFailure({ wanted, text: errorText(cause) });
      });
    return () => controller.abort();
    // `waiting` turns false with the answer: asking again then would never end.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, version]);

  useEffect(() => {
    const again = () => setVersion((value) => value + 1);
    window.addEventListener(GYMNASTS_CHANGED, again);
    return () => window.removeEventListener(GYMNASTS_CHANGED, again);
  }, []);

  async function more() {
    setLoadingMore(true);
    try {
      const next = await clubRequest<AthleteList>(`/api/v1/owner/athletes?${wanted}&page=${pages.current + 1}`);
      setFailure(null);
      if (next.page > pages.current) pages.current = next.page;
      setRead((current) => (current.wanted === wanted ? { wanted, list: joinPages(current.list, next) } : current));
    } catch (cause) {
      setFailure({ wanted, text: errorText(cause) });
    } finally {
      setLoadingMore(false);
    }
  }

  const at = list.items.findIndex((item) => item.athleteId === openId);
  const opener = useRef<string | null>(null);
  /** This screen added the step that the back button undoes. */
  const pushed = useRef(false);
  const open = useCallback(
    (athleteId: string) => {
      // The first one can be closed with the phone's back button; the next ones take its place.
      if (!openId) pushed.current = true;
      change({ athleteId }, { back: !openId });
      opener.current = athleteId;
    },
    [change, openId]
  );
  const close = useCallback(() => {
    // Going back leaves no empty steps behind; a record opened from a link has none to undo.
    if (pushed.current) window.history.back();
    else change({ athleteId: null });
  }, [change]);
  const wasOpen = useRef(openId);
  useEffect(() => {
    if (wasOpen.current && !openId) {
      pushed.current = false;
      document.getElementById(`gymnast-${opener.current ?? wasOpen.current}`)?.focus();
    }
    wasOpen.current = openId;
  }, [openId]);

  const total = list.total;
  // Of the list on screen, not of the one on its way.
  const heading = waiting && failed ? "Gimnastas" : headingOf(list, filtersOf(new URLSearchParams(read.wanted)));
  const filtered = Boolean(q || groupId);
  /** A club that has just begun: nothing to look for yet. */
  const nobody = !waiting && !failed && !archived && !filtered && total === 0;

  return (
    <div
      className={cn("lg:grid lg:items-start lg:gap-7", openId && "lg:grid-cols-[minmax(0,1fr)_minmax(380px,440px)]")}
    >
      <div className="min-w-0">
        <h1 aria-live="polite" className="mb-3.5 text-[31px] font-bold lg:mb-[22px] lg:text-[40px]">
          {nobody ? "Gimnastas" : heading}
        </h1>

        {sites.length > 1 ? (
          <nav aria-label="Sede" className="mb-3 flex flex-wrap gap-1.5">
            {sites.map((site) => (
              <Link
                key={site.id}
                href={`/owner/athletes?${new URLSearchParams({ organizationId: scope.organizationId, locationId: site.id })}`}
                aria-current={site.id === scope.locationId ? "page" : undefined}
                className="inline-flex min-h-11 items-center rounded-[14px] bg-club-fill px-4 font-semibold aria-[current=page]:bg-club-ink aria-[current=page]:text-club-bg"
              >
                {site.name}
              </Link>
            ))}
          </nav>
        ) : null}

        <label
          className={cn(
            "flex items-center gap-2.5 rounded-2xl bg-club-fill px-4 text-club-soft focus-within:outline focus-within:outline-[3px] focus-within:outline-club-go",
            nobody && "hidden"
          )}
        >
          <ClubIcon name="buscar" />
          <span className="sr-only">{scope.coach ? "Buscar gimnasta" : "Buscar gimnasta o familia"}</span>
          <input
            type="search"
            value={text}
            onChange={(event) => setText(event.target.value)}
            autoComplete="off"
            maxLength={80}
            placeholder={scope.coach ? "Buscar gimnasta" : "Gimnasta o familia"}
            className="min-h-[54px] min-w-0 flex-1 [--club-focus:transparent] bg-transparent text-club-ink outline-none placeholder:text-club-soft"
          />
        </label>

        {list.groups.length ? (
          <GroupFilter
            groups={list.groups}
            withoutGroup={list.withoutGroup}
            value={groupId}
            onChange={(value) => change({ groupId: value })}
          />
        ) : null}

        {failed ? (
          <div
            role="alert"
            className="mb-3 flex flex-wrap items-center gap-3 rounded-2xl border border-club-line px-4 py-3"
          >
            <p className="flex-1">{failed}</p>
            <ClubButton tone="soft" onClick={() => setVersion((value) => value + 1)}>
              Volver a intentarlo
            </ClubButton>
          </div>
        ) : null}

        <ul
          aria-busy={waiting && !failed}
          className={cn("grid grid-cols-[minmax(0,1fr)] gap-0.5 transition-opacity", waiting && "opacity-55")}
        >
          {/* When the new filter could not be read, the old names would pass for its answer. */}
          {(waiting && failed ? [] : list.items).map((item) => (
            <li key={item.athleteId} className="[contain-intrinsic-size:auto_64px] [content-visibility:auto]">
              <Row
                item={item}
                groups={list.groups}
                filter={groupId}
                current={item.athleteId === openId}
                narrow={Boolean(openId)}
                onOpen={open}
              />
            </li>
          ))}
        </ul>
        {!waiting && !failed && list.items.length === 0 ? (
          <Empty
            filtered={filtered}
            q={q}
            inGroup={Boolean(groupId)}
            archived={archived}
            scope={scope}
            onClear={() => change({ q: null, groupId: null })}
          />
        ) : null}

        {!waiting && list.items.length < total ? (
          <ClubButton
            tone="soft"
            className="mt-4 w-full"
            aria-disabled={loadingMore}
            onClick={() => (loadingMore ? undefined : void more())}
          >
            {loadingMore ? "Cargando…" : `Ver más (quedan ${total - list.items.length})`}
          </ClubButton>
        ) : null}

        {scope.coach ? null : (
          <p className="mt-6">
            <button
              type="button"
              onClick={() => change({ status: archived ? null : "archived", groupId: null, q: null, athleteId: null })}
              className="min-h-11 font-semibold text-club-soft underline-offset-4 hover:text-club-ink hover:underline"
            >
              {archived ? "Volver a quienes entrenan" : "Ver fichas archivadas"}
            </button>
          </p>
        )}
      </div>

      {openId ? (
        <RecordPane onClose={close}>
          <GymnastRecord
            scope={scope}
            athleteId={openId}
            known={list.items[at]}
            groups={list.groups}
            place={
              at === -1
                ? undefined
                : {
                    at: at + 1,
                    of: total,
                    previous: list.items[at - 1]?.athleteId,
                    next: list.items[at + 1]?.athleteId,
                  }
            }
            onOpen={open}
            onClose={close}
          />
        </RecordPane>
      ) : null}
    </div>
  );
}

/** More chips than these are a wall on a computer and an endless strip on a phone. */
const MANY_GROUPS = 8;

function GroupFilter({
  groups,
  withoutGroup,
  value,
  onChange,
}: {
  groups: AthleteList["groups"];
  withoutGroup: number;
  value: string | null;
  onChange: (groupId: string | null) => void;
}) {
  const id = useId();
  const strip = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const many = groups.length > MANY_GROUPS;
  const shown = many ? groups.filter(({ groupId }) => groupId === value) : groups;

  useEffect(() => {
    // The chosen one may come from the search, and be out of sight on a phone.
    const box = strip.current;
    const chip = box?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (box && chip) box.scrollLeft = chip.offsetLeft - (box.clientWidth - chip.offsetWidth) / 2;
  }, [value]);

  return (
    <div
      ref={strip}
      role="group"
      aria-label="Filtrar por grupo"
      className="relative -mx-4 my-2.5 flex gap-2 overflow-x-auto px-4 py-1 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0"
    >
      <GroupChip name="Todos" pressed={!value} onClick={() => onChange(null)} />
      {shown.map((group) => (
        <GroupChip
          key={group.groupId}
          name={group.name}
          look={group.look ?? undefined}
          detail={group.memberCount}
          pressed={group.groupId === value}
          onClick={() => onChange(group.groupId === value ? null : group.groupId)}
        />
      ))}
      {many ? (
        <>
          <ClubButton tone="soft" aria-haspopup="dialog" onClick={() => setOpen(true)}>
            {shown.length ? "Otro grupo" : "Elegir grupo"}
            <ClubIcon name="siguiente" />
          </ClubButton>
          <ClubDialog
            open={open}
            onClose={() => setOpen(false)}
            label="Elegir grupo"
            className="m-auto max-h-[calc(100dvh-24px)]"
          >
            <div className="grid gap-4 p-5">
              <h2 id={id} className="text-2xl font-bold">
                Elige un grupo
              </h2>
              <GroupPicker
                groups={groups}
                value={value}
                labelledBy={id}
                onChange={(groupId) => {
                  setOpen(false);
                  onChange(groupId);
                }}
              />
            </div>
          </ClubDialog>
        </>
      ) : null}
      {withoutGroup ? (
        <GroupChip
          name="Sin grupo"
          detail={withoutGroup}
          pressed={value === "none"}
          onClick={() => onChange(value === "none" ? null : "none")}
        />
      ) : null}
    </div>
  );
}

/** Beside the list on a wide screen; the whole screen, as a dialog, on a phone. */
function RecordPane({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  const box = useRef<HTMLDialogElement>(null);
  const closing = useRef(onClose);
  useEffect(() => {
    closing.current = onClose;
  });

  useEffect(() => {
    const dialog = box.current;
    if (!dialog) return;
    const wide = window.matchMedia("(min-width: 1024px)");
    const page = document.documentElement;
    const show = () => {
      dialog.close();
      if (wide.matches) {
        page.style.overflow = "";
        // Without `show()`: it would move the focus away from the list.
        dialog.setAttribute("open", "");
      } else {
        dialog.showModal();
        page.style.overflow = "hidden";
      }
      dialog.querySelector("h2")?.focus({ preventScroll: true });
    };
    show();
    wide.addEventListener("change", show);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && wide.matches && !document.querySelector("dialog:modal")) closing.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      wide.removeEventListener("change", show);
      window.removeEventListener("keydown", onKey);
      page.style.overflow = "";
      dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={box}
      aria-label="Ficha de gimnasta"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onScroll={(event) => event.currentTarget.toggleAttribute("data-scrolled", event.currentTarget.scrollTop > 4)}
      className="m-0 h-dvh max-h-none w-screen max-w-none overflow-auto bg-club-bg p-0 text-club-ink lg:sticky lg:top-3 lg:h-auto lg:max-h-[calc(100dvh-24px)] lg:w-auto lg:rounded-[26px] lg:shadow-[0_0_0_1px_var(--club-line)]"
    >
      {children}
    </dialog>
  );
}

function Row({
  item,
  groups,
  filter,
  current,
  narrow,
  onOpen,
}: {
  item: AthleteListItem;
  groups: AthleteList["groups"];
  /** The group being looked at: she wears its leotard, also when she trains in another one. */
  filter: string | null;
  current: boolean;
  /** The record is open beside: less room. */
  narrow: boolean;
  onOpen: (athleteId: string) => void;
}) {
  const worn = item.groups.find(({ groupId }) => groupId === filter) ?? item.groups[0];
  const look = groups.find(({ groupId }) => groupId === worn?.groupId)?.look;
  const about = [
    ageOf(item.dateOfBirth),
    item.groups.length ? item.groups.map(({ name }) => name).join(", ") : "Sin grupo",
    item.isActive && item.classCount === 0 ? "sin clase" : null,
  ].filter(Boolean);
  return (
    <button
      id={`gymnast-${item.athleteId}`}
      type="button"
      aria-current={current || undefined}
      onClick={() => onOpen(item.athleteId)}
      className={cn(
        "grid min-h-16 w-full [--club-focus-offset:-3px] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 rounded-2xl px-2 py-2 text-left hover:bg-club-fill aria-[current]:bg-club-fill lg:px-3",
        !narrow && "xl:grid-cols-[auto_minmax(0,1.2fr)_minmax(0,1fr)_110px_110px]"
      )}
    >
      {look ? (
        <Leotard look={look} name={item.name} />
      ) : (
        <span className="grid h-10 w-10 place-items-center rounded-full bg-club-fill text-club-soft">
          <ClubIcon name="gimnastas" />
        </span>
      )}
      <span className="min-w-0">
        <b className="block break-words text-[17px] font-semibold leading-snug">{item.name}</b>
        <span className="block break-words text-[15px] leading-snug text-club-soft">{about.join(", ")}</span>
      </span>
      {narrow ? null : <span className="hidden min-w-0 truncate text-club-soft xl:block">{item.adults}</span>}
      {narrow ? null : (
        <span className="hidden xl:block">
          {item.recentAttendance.length ? <AttendanceDots marks={lastMarks(item.recentAttendance)} /> : null}
        </span>
      )}
      <span className="text-right font-bold text-club-due">
        {item.overdue?.map(({ cents, currency }) => (
          <span key={currency} className="block">
            Debe {money(cents, currency)}
          </span>
        ))}
      </span>
    </button>
  );
}

function Empty({
  filtered,
  q,
  inGroup,
  archived,
  scope,
  onClear,
}: {
  filtered: boolean;
  q: string;
  inGroup: boolean;
  archived: boolean;
  scope: RecordScope;
  onClear: () => void;
}) {
  if (filtered) {
    const hint = [q ? "Prueba con el apellido." : "", q && inGroup ? "Solo se ha buscado en este grupo." : ""];
    return (
      <div className="grid justify-items-start gap-3 py-3">
        <p className="text-club-soft empty:hidden">{hint.filter(Boolean).join(" ")}</p>
        <ClubButton tone="soft" onClick={onClear}>
          Quitar el filtro
        </ClubButton>
      </div>
    );
  }
  if (archived) return <p className="py-3 text-club-soft">No has archivado ninguna ficha.</p>;
  if (scope.coach) return <p className="py-3 text-club-soft">Todavía no hay gimnastas en los grupos de esta sede.</p>;
  return (
    <EmptyStage
      of="gimnastas"
      title="Aquí estarán tus gimnastas"
      actions={
        <>
          <AddGymnast
            inWords
            organizationId={scope.organizationId}
            locationId={scope.locationId}
            importHref={scope.canPlace ? importHref(scope.organizationId) : null}
            seesMoney={scope.seesMoney}
          />
          {scope.canPlace ? (
            <ClubButton asChild tone="soft">
              <Link href={importHref(scope.organizationId)}>Traer la lista de Excel</Link>
            </ClubButton>
          ) : null}
        </>
      }
    >
      <p>Todavía no hay ninguna. Empieza por un nombre o trae la lista entera.</p>
    </EmptyStage>
  );
}

const importHref = (organizationId: string) => `/owner/athletes/import?${new URLSearchParams({ organizationId })}`;
