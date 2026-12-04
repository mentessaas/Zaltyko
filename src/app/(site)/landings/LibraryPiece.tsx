"use client";

import { useMemo, useState } from "react";
import { AppHead, TabletFrame } from "@/app/(site)/mat/story/devices";
import { LIBRARY_SAMPLE } from "./library-sample";

function normalized(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

export function LibraryPiece(): JSX.Element {
  const [discipline, setDiscipline] = useState<"GAF" | "GAM">("GAF");
  const [query, setQuery] = useState("");
  const [selectedKey, setSelectedKey] = useState("ub_glide_kip_lb");
  const [level, setLevel] = useState<string[]>([]);
  const filtered = useMemo(
    () =>
      LIBRARY_SAMPLE.filter(
        (entry) =>
          entry.discipline === discipline &&
          [entry.name, entry.shortName, entry.apparatus].some((value) =>
            normalized(value).includes(normalized(query.trim()))
          )
      ),
    [discipline, query]
  );
  const selected =
    LIBRARY_SAMPLE.find(
      (entry) => entry.key === selectedKey && entry.discipline === discipline
    ) ?? filtered[0];
  const lastThree = level
    .slice(-3)
    .map((key) => LIBRARY_SAMPLE.find((entry) => entry.key === key)?.shortName)
    .filter((value): value is string => value !== undefined);
  const changeDiscipline = (value: "GAF" | "GAM") => {
    setDiscipline(value);
    const first = LIBRARY_SAMPLE.find((entry) => entry.discipline === value);
    if (first) setSelectedKey(first.key);
  };

  return (
    <TabletFrame className="w-full max-w-[560px]">
      <AppHead
        title="Biblioteca de elementos"
        sub="16 de 1.301 · textos reales de la biblioteca"
      />
      <div className="bg-white p-4 sm:p-5">
        <div className="flex gap-2">
          {(
            [
              ["GAF", "Femenina"],
              ["GAM", "Masculina"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={discipline === key}
              onClick={() => changeDiscipline(key)}
              className={`inline-flex min-h-11 items-center rounded-sm border px-4 font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-mat ${discipline === key ? "border-mat bg-mat text-white" : "border-chalk-line bg-white text-mat-night"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="sr-only" htmlFor="library-search">
          Buscar un elemento
        </label>
        <input
          id="library-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Busca: kippe, Yurchenko, plancha…"
          className="mt-4 min-h-11 w-full rounded-sm border border-chalk-line px-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-mat"
        />
        {filtered.length ? (
          <ul className="mt-3 max-h-[220px] overflow-y-auto border-t border-chalk-line">
            {filtered.map((entry) => (
              <li key={entry.key}>
                <button
                  type="button"
                  aria-pressed={selected?.key === entry.key}
                  onClick={() => setSelectedKey(entry.key)}
                  className={`flex min-h-[58px] w-full items-center justify-between gap-3 border-b border-chalk-line px-3 py-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-mat ${selected?.key === entry.key ? "bg-mat-wash" : "hover:bg-chalk"}`}
                >
                  <span className="font-bold">
                    {entry.shortName}
                    <small className="mt-1 block text-xs font-medium text-ramp-500">
                      {entry.apparatus} ·{" "}
                      {entry.valueKind === "letter"
                        ? `valor ${entry.value}`
                        : `${entry.value} puntos`}
                    </small>
                  </span>
                  <span className="font-display text-xl font-black text-mat [font-stretch:64%]">
                    {entry.value}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 py-4 text-sm text-ramp-600">
            No hay ningún elemento con ese nombre en esta muestra.
          </p>
        )}
        {selected ? (
          <div className="mt-4 flex gap-4 border-t-[3px] border-mat-night pt-4">
            <div className="shrink-0">
              <p className="font-display text-[3.5rem] font-black leading-none tabular text-mat [font-stretch:64%]">
                {selected.value}
              </p>
              <small>
                {selected.valueKind === "letter" ? "valor" : "puntos"}
              </small>
            </div>
            <div className="min-w-0">
              <p className="font-bold">{selected.name}</p>
              <small className="mt-1 block text-ramp-500">
                {selected.apparatus} · grupo: {selected.group} · n.º{" "}
                {selected.code}
              </small>
              <p className="mt-2 text-sm leading-relaxed text-ramp-600">
                {selected.description}
              </p>
            </div>
          </div>
        ) : null}
        {selected ? (
          <button
            type="button"
            disabled={level.includes(selected.key)}
            onClick={() => setLevel((current) => [...current, selected.key])}
            className="mt-4 inline-flex min-h-11 items-center rounded-md bg-mat px-4 font-extrabold text-white hover:bg-mat-deep focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mat disabled:cursor-not-allowed disabled:bg-chalk-dust disabled:text-ramp-500"
          >
            {level.includes(selected.key)
              ? "Ya está en el nivel"
              : "Añadir al nivel"}
          </button>
        ) : null}
        <div
          aria-live="polite"
          className="mt-4 flex flex-wrap items-center gap-2 border-t border-chalk-line pt-3 text-sm"
        >
          <span className="font-bold">
            Nivel 3 · {level.length}{" "}
            {level.length === 1 ? "elemento" : "elementos"}
          </span>
          {lastThree.map((name, index) => (
            <span
              key={`${name}-${index}`}
              className="rounded-sm bg-mat-wash px-2 py-1 text-xs font-semibold"
            >
              {name}
            </span>
          ))}
          {level.length ? (
            <button
              type="button"
              onClick={() => setLevel([])}
              className="ml-auto inline-flex min-h-11 items-center px-2 font-bold text-mat underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-mat"
            >
              Vaciar
            </button>
          ) : null}
        </div>
      </div>
    </TabletFrame>
  );
}
