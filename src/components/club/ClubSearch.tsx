"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

import { useHydrated } from "@/lib/auth/use-hydrated";
import { clubRequest, errorText } from "@/lib/club-ui/request";
import type { SearchResult } from "@/modules/owner-directory/application/search";

import { ClubDialog } from "./ClubDialog";
import { ClubIcon } from "./ClubIcon";
import { Leotard } from "./Leotard";

const KIND: Record<SearchResult["type"], string> = {
  athlete: "Gimnasta",
  guardian: "Familia",
  group: "Grupo",
  class: "Clase",
  invoice: "Recibo",
};

function resultHref(item: SearchResult, scope: URLSearchParams, coach: boolean): string {
  const to = (path: string, extra: Record<string, string> = {}) => {
    const query = new URLSearchParams(scope);
    for (const [name, value] of Object.entries(extra)) query.set(name, value);
    return `${path}?${query}`;
  };
  switch (item.type) {
    case "athlete":
      return to("/owner/athletes", { athleteId: item.id });
    case "guardian":
      return to("/owner/athletes", item.athleteId ? { athleteId: item.athleteId } : { q: item.title });
    case "group":
      return to("/owner/athletes", { groupId: item.id });
    case "class":
      return to(coach ? "/owner/calendar" : "/owner/classes");
    case "invoice":
      return to("/owner/monthly-invoices");
  }
}

/** One box for everything the person may see. Opens with ⌘K or Ctrl K. */
export function ClubSearch({
  organizationId,
  locationId,
  coach,
}: {
  organizationId: string;
  locationId?: string | null;
  coach: boolean;
}) {
  const [open, setOpen] = useState(false);
  const hydrated = useHydrated();

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Buscar"
        aria-keyshortcuts="Meta+K Control+K"
        className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-club-fill text-club-soft hover:bg-club-fill-2 xl:flex xl:w-auto xl:gap-2.5 xl:rounded-[14px] xl:px-3.5"
      >
        <ClubIcon name="buscar" />
        <span aria-hidden="true" className="hidden xl:inline">
          Buscar
        </span>
        <kbd
          aria-hidden="true"
          className="ml-3 hidden min-w-10 text-right font-[inherit] text-sm font-semibold xl:inline-block"
        >
          {hydrated ? (/Mac|iP/.test(navigator.platform) ? "⌘K" : "Ctrl K") : null}
        </kbd>
      </button>
      <ClubDialog
        open={open}
        onClose={() => setOpen(false)}
        label="Buscar"
        className="mx-auto mb-auto mt-3 lg:mt-[10vh]"
      >
        <SearchBox
          organizationId={organizationId}
          locationId={locationId}
          coach={coach}
          onDone={() => setOpen(false)}
        />
      </ClubDialog>
    </>
  );
}

function SearchBox({
  organizationId,
  locationId,
  coach,
  onDone,
}: {
  organizationId: string;
  locationId?: string | null;
  coach: boolean;
  onDone: () => void;
}) {
  const [text, setText] = useState("");
  const [found, setFound] = useState<{ q: string; items: SearchResult[]; error?: string } | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const hint = useId();
  const q = text.trim();
  const scope = new URLSearchParams({ organizationId });
  if (locationId) scope.set("locationId", locationId);
  const query = scope.toString();

  useEffect(() => {
    if (q.length < 2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      clubRequest<{ items: SearchResult[] }>(`/api/v1/owner/search?${query}&${new URLSearchParams({ q })}`, {
        signal: controller.signal,
      })
        .then(({ items }) => setFound({ q, items }))
        .catch((cause: unknown) => {
          if (!controller.signal.aborted) setFound({ q, items: [], error: errorText(cause) });
        });
    }, 200);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [q, query]);

  const move = (event: KeyboardEvent) => {
    const links = [...(list.current?.querySelectorAll("a") ?? [])];
    const at = links.indexOf(document.activeElement as HTMLAnchorElement);
    if (event.key === "Enter" && at === -1) links[0]?.click();
    else if (event.key === "ArrowDown") links[Math.min(at + 1, links.length - 1)]?.focus();
    else if (event.key === "ArrowUp") (at > 0 ? links[at - 1] : input.current)?.focus();
    else return;
    event.preventDefault();
  };
  const current = q.length >= 2 && found?.q === q ? found : null;

  return (
    <div onKeyDown={move} className="p-3">
      <label className="flex items-center gap-2.5 rounded-2xl bg-club-fill px-4 text-club-soft focus-within:outline focus-within:outline-[3px] focus-within:outline-club-go">
        <ClubIcon name="buscar" />
        <span className="sr-only">Buscar</span>
        <input
          ref={input}
          autoFocus
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          autoComplete="off"
          aria-describedby={hint}
          placeholder={coach ? "Una gimnasta, un grupo o una clase" : "Una gimnasta, su familia, un grupo…"}
          className="min-h-[54px] min-w-0 flex-1 [--club-focus:transparent] bg-transparent text-club-ink outline-none placeholder:text-club-soft"
        />
        <button type="button" onClick={onDone} className="min-h-11 shrink-0 font-semibold text-club-ink">
          Cerrar
        </button>
      </label>
      <p id={hint} role="status" className="px-3 pb-1 pt-3 text-club-soft empty:hidden">
        {q.length < 2
          ? "Escribe al menos dos letras."
          : !current
            ? "Buscando…"
            : current.error
              ? current.error
              : current.items.length === 0
                ? `Nada con «${q}».`
                : ""}
      </p>
      {/* Enter opens the first one while nothing else is chosen: it shows. */}
      <ul
        ref={list}
        className="grid grid-cols-[minmax(0,1fr)] gap-0.5 pt-1 [&:not(:focus-within)>li:first-child>a]:bg-club-fill"
      >
        {current?.items.map((item) => (
          <li key={`${item.type}:${item.id}`}>
            <Link
              href={resultHref(item, scope, coach)}
              onClick={onDone}
              className="flex min-h-[60px] items-center gap-3.5 rounded-2xl px-3 py-1.5 hover:bg-club-fill focus-visible:bg-club-fill"
            >
              {item.look ? (
                <Leotard look={item.look} name={item.type === "athlete" ? item.title : undefined} />
              ) : (
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-club-fill text-club-soft">
                  <ClubIcon
                    name={item.type === "invoice" ? "cobros" : item.type === "guardian" ? "cuenta" : "gimnastas"}
                  />
                </span>
              )}
              <span className="min-w-0 flex-1">
                <b className="block truncate text-[17px] font-semibold">{item.title}</b>
                <span className="block truncate text-[15px] text-club-soft">
                  {item.archived ? "Ficha archivada" : (item.detail ?? KIND[item.type])}
                </span>
              </span>
              {item.detail ? <span className="shrink-0 text-sm text-club-soft">{KIND[item.type]}</span> : null}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
