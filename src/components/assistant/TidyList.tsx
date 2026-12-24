"use client";

import { useState } from "react";

import { ClubButton, Segmented } from "@/components/club/controls";
import { fieldClass } from "@/components/club/schedule/fields";
import { LIST_MAX_CHARS, LIST_MAX_ROWS, type TidyList as Tidy } from "@/modules/assistant/domain/list";

import { CopyAndGo } from "./CopyAndGo";
import { PhotoCover } from "./PhotoCover";
import type { Place } from "./request";
import { useProposal } from "./useProposal";

const NOTHING = "No he encontrado gimnastas. Mira que haya un nombre en cada línea.";
const many = (count: number, one: string, several: string) => `${count} ${count === 1 ? one : several}`;

export function TidyList({ place, photo }: { place: Place; photo: boolean }) {
  const [source, setSource] = useState<"text" | "photo">("text");
  const [text, setText] = useState("");
  const [picture, setPicture] = useState<string | null>(null);
  const [informed, setInformed] = useState(false);
  const { proposal, setProposal, busy, error, ask } = useProposal<Tidy>("list", place);
  const long = text.split("\n").filter((line) => line.trim()).length > LIST_MAX_ROWS;
  const ready = informed && (source === "photo" ? picture !== null : text.trim().length > 2 && !long);
  const rows = proposal?.table.split("\n").slice(1).map((row) => row.split("\t")) ?? [];

  return (
    <>
      <p className="mb-5 text-club-soft">
        Muchas listas ya se leen solas al dar de alta a las gimnastas. Esto es para las que no hay por dónde cogerlas.
      </p>
      {photo ? (
        <Segmented
          label="Qué tienes"
          options={[
            { value: "text", label: "La tengo escrita" },
            { value: "photo", label: "Tengo una foto" },
          ]}
          value={source}
          onChange={(value) => {
            setSource(value);
            setPicture(null);
            setProposal(null);
          }}
          className="mb-4"
        />
      ) : null}
      {source === "photo" ? (
        <PhotoCover onReady={setPicture} disabled={busy} />
      ) : (
        <label className="grid gap-1.5 font-semibold">
          Pega la lista
          <textarea
            rows={8}
            spellCheck={false}
            maxLength={LIST_MAX_CHARS}
            value={text}
            onChange={(event) => setText(event.target.value)}
            className={`${fieldClass} resize-y py-3 leading-relaxed`}
          />
        </label>
      )}
      {long ? (
        <p role="alert" className="mt-2 font-semibold">
          Son más de {LIST_MAX_ROWS} líneas. Pégala en dos veces.
        </p>
      ) : null}
      <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-2xl bg-club-fill p-4">
        <input
          type="checkbox"
          checked={informed}
          disabled={busy}
          onChange={(event) => setInformed(event.target.checked)}
          className="mt-0.5 h-6 w-6 shrink-0 accent-[var(--club-go)]"
        />
        Declaro que tengo base legal para tratar estos datos y que he informado a las familias.
      </label>
      <ClubButton
        tone={rows.length ? "soft" : "go"}
        className="mt-4"
        disabled={busy || !ready}
        onClick={() =>
          void (source === "photo"
            ? ask({ photo: picture, covered: true, legalBasisConfirmed: true }, NOTHING, "photo")
            : ask({ text, legalBasisConfirmed: true }, NOTHING))
        }
      >
        {busy ? "Ordenando… puede tardar medio minuto" : "Ordenar la lista"}
      </ClubButton>
      <p role="alert" className="mt-3 font-semibold empty:hidden">
        {error || (proposal && !rows.length && !proposal.health ? NOTHING : "")}
      </p>

      {proposal && (rows.length || proposal.health) && !busy ? (
        <section aria-labelledby="tidy-list" className="mt-9">
          <h2 id="tidy-list" className="text-2xl font-bold">
            {many(rows.length, "gimnasta", "gimnastas")}
          </h2>
          <p className="mt-1 text-club-soft">
            {source === "photo" ? "Compáralas con la foto, una a una. Las fechas no se leen." : "Compáralas con tu lista antes de seguir."}
          </p>
          <div className="mt-4 overflow-x-auto" tabIndex={0} role="region" aria-labelledby="tidy-list">
            <table className="w-full text-left text-base">
              <thead>
                <tr className="text-club-soft">
                  {["Nombre", "Apellidos", "Nacimiento", "Grupo"].map((title) => (
                    <th key={title} scope="col" className="py-2 pr-4 font-semibold">
                      {title}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-club-fill-2">
                {rows.map((row, index) => (
                  <tr key={index}>
                    {row.map((value, column) => (
                      <td key={column} className="py-2 pr-4">
                        {value || <span className="text-club-soft">—</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Missing title={many(proposal.unread.length, "línea sin gimnasta", "líneas sin gimnasta")} items={proposal.unread} />
          {proposal.dropped || proposal.datesDropped || proposal.health ? (
            <p role="status" className="mt-4 rounded-2xl bg-club-fill px-4 py-3">
              {[
                proposal.health ? `${many(proposal.health, "línea parece hablar", "líneas parecen hablar")} de salud y no ${proposal.health === 1 ? "ha" : "han"} salido de aquí. Quita esa parte y ordénala otra vez; si era un nombre, pon a esa gimnasta a mano` : "",
                proposal.dropped ? `${many(proposal.dropped, "nombre no estaba", "nombres no estaban")} en tu lista y no se ${proposal.dropped === 1 ? "ha" : "han"} puesto` : "",
                proposal.datesDropped ? `${many(proposal.datesDropped, "fecha no quedaba clara", "fechas no quedaban claras")} y ${proposal.datesDropped === 1 ? "va vacía" : "van vacías"}` : "",
              ]
                .filter(Boolean)
                .join("; ")}
              .
            </p>
          ) : null}
          <div className="mt-6">
            <CopyAndGo
              text={proposal.table}
              href={`/owner/setup?${new URLSearchParams({ organizationId: place.organizationId, paso: "lista" })}`}
              go="Ir a dar de alta"
            />
          </div>
        </section>
      ) : null}
    </>
  );
}

function Missing({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <details open={items.length <= 5} className="mt-5">
      <summary className="cursor-pointer font-semibold">{title}</summary>
      <ul className="mt-2 grid gap-1 text-club-soft">
        {items.map((item, index) => (
          <li key={index} className="break-words">
            {item}
          </li>
        ))}
      </ul>
    </details>
  );
}
