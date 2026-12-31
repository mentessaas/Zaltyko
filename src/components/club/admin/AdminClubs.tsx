"use client";

import Link from "next/link";
import { useState } from "react";

import type { Leotard as Look } from "@/lib/club-ui/design";

import { Segmented } from "../controls";
import { Leotard } from "../Leotard";

export interface ClubLine {
  id: string;
  name: string;
  look: Look;
  where: string;
  gymnasts: number;
  plan: string;
  seen: string;
  needsHelp: boolean;
  mine: boolean;
  path: string;
}

type Which = "todos" | "ayuda" | "mios";
const plain = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Every club of today, with where it is. One line each; the rest is in its record. */
export function AdminClubs({ clubs }: { clubs: readonly ClubLine[] }) {
  const [which, setWhich] = useState<Which>("todos");
  const [text, setText] = useState("");
  const shown = clubs.filter(
    ({ name, mine, needsHelp }) =>
      (which === "todos" ? true : which === "mios" ? mine : needsHelp) && plain(name).includes(plain(text.trim()))
  );
  return (
    <>
      <div className="mt-5 flex flex-wrap items-center gap-2.5">
        <input
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-label="Buscar un club"
          placeholder="Buscar un club"
          className="min-h-12 min-w-0 flex-[1_1_240px] rounded-[14px] bg-club-fill px-4 placeholder:text-club-soft lg:max-w-[420px]"
        />
        <Segmented
          label="Qué clubes"
          value={which}
          onChange={setWhich}
          options={[
            { value: "todos", label: "Todos" },
            { value: "ayuda", label: "A medias" },
            { value: "mios", label: "Míos" },
          ]}
        />
      </div>
      <p role="status" className="sr-only">
        {shown.length === 1 ? "1 club" : `${shown.length} clubes`}
      </p>
      {shown.length ? (
        <ul className="mt-5 lg:mt-7">
          {shown.map((club) => (
            <li key={club.id} className="border-t border-club-line first:border-0">
              <Link href={club.path} className="-mx-2 flex min-h-[84px] items-center gap-4 rounded-[18px] px-2 py-3 hover:bg-club-fill">
                <Leotard look={club.look} name={club.name} className="w-12" />
                <span className="min-w-0 flex-1 lg:grid lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1.2fr)] lg:items-center lg:gap-5">
                  <b className="block break-words text-lg font-semibold leading-snug">
                    {club.name}
                    {club.mine ? <span className="ml-2 rounded-[8px] bg-club-fill-2 px-2 py-0.5 text-sm font-semibold">Tuyo</span> : null}
                  </b>
                  <span className={club.needsHelp ? "block font-semibold" : "block"}>{club.where}</span>
                  <span className="text-club-soft lg:block">
                    {club.gymnasts} {club.gymnasts === 1 ? "gimnasta" : "gimnastas"}
                    <span className="lg:hidden">. Entró {club.seen}</span>
                  </span>
                  <span className="hidden text-club-soft lg:block">
                    {club.plan}
                    <br />
                    Entró {club.seen}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-6 rounded-[18px] bg-club-fill p-5 text-lg">
          {text.trim() ? "Ningún club se llama así." : which === "ayuda" ? "Ninguno está a medias." : "Aquí no hay ninguno."}
        </p>
      )}
    </>
  );
}
