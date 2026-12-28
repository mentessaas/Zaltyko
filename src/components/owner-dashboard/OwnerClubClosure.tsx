"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";

import { ClubDialog } from "@/components/club/ClubDialog";
import { ClubButton } from "@/components/club/controls";
import { isClubName, type ClubClosureState } from "@/modules/data-rights/domain/club-closure";

const ENDPOINT = "/api/v1/owner/club-closure";
const SUPPORT = "hola@zaltyko.com";
const day = new Intl.DateTimeFormat("es-ES", { dateStyle: "long", timeZone: "Europe/Madrid" });

async function call(request: Promise<Response>): Promise<{ club: ClubClosureState | null } | { error: string }> {
  const unknown = "No hemos podido hacerlo. Comprueba tu conexión y vuelve a intentarlo.";
  try {
    const response = await request;
    const body = (await response.json()) as { ok?: boolean; message?: string; data?: { club?: ClubClosureState | null } };
    if (response.ok && body.ok === true && body.data?.club !== undefined) return { club: body.data.club };
    return { error: [409, 422, 503].includes(response.status) && body.message ? body.message : unknown };
  } catch {
    return { error: unknown };
  }
}

function send(method: "POST" | "DELETE", body: Record<string, string>) {
  return call(fetch(ENDPOINT, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
}

/**
 * Leaving Zaltyko: the club goes on as always for 30 days, can take its data
 * away and can change its mind, and then it is erased. Below the download of
 * the data, which has to come first.
 */
export function OwnerClubClosure({ organizationId }: { organizationId: string }) {
  const [club, setClub] = useState<ClubClosureState | null>(null);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const changed = useRef(false);
  const field = useId();

  const load = useCallback(
    async (signal: AbortSignal) => {
      const result = await call(fetch(`${ENDPOINT}?${new URLSearchParams({ organizationId })}`, { cache: "no-store", signal }));
      // Without an answer nothing is offered: the terms say that a mail is enough.
      if (!signal.aborted && "club" in result) setClub(result.club);
    },
    [organizationId]
  );
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);
  useEffect(() => {
    if (!changed.current) return;
    changed.current = false;
    heading.current?.focus();
  }, [club]);

  if (!club) return null;

  async function change(request: ReturnType<typeof send>) {
    setBusy(true);
    setError(null);
    const result = await request;
    setBusy(false);
    if ("error" in result) return setError(result.error);
    changed.current = true;
    setOpen(false);
    setName("");
    setClub(result.club);
  }

  const failure = error ? (
    <p role="alert" className="mt-4 rounded-[14px] bg-club-fill p-4 font-semibold text-club-due">
      {error}
    </p>
  ) : null;

  if (club.closure) {
    return (
      <section className="mt-6 rounded-[18px] border border-club-due bg-club-bg p-5 text-club-ink sm:p-6">
        <h2 ref={heading} tabIndex={-1} className="font-club-display text-2xl font-bold outline-none">
          El club se borra a partir del {day.format(new Date(club.closure.eraseOn))}
        </h2>
        <p className="mt-2 max-w-[56ch]">
          Se pidió el {day.format(new Date(club.closure.requestedAt))}. Hasta ese día puedes seguir usándolo. Descarga antes tus datos, aquí
          arriba: después no se podrán recuperar.
        </p>
        {failure}
        <ClubButton tone="soft" className="mt-4 w-full sm:w-auto" disabled={busy} onClick={() => void change(send("DELETE", { organizationId }))}>
          {busy ? "Un momento…" : "No cerrar el club"}
        </ClubButton>
      </section>
    );
  }

  const written = isClubName(name, club.clubName);
  return (
    <section className="mt-6 rounded-[18px] border border-club-line bg-club-bg p-5 text-club-ink sm:flex sm:items-center sm:justify-between sm:gap-6 sm:p-6">
      <div>
        <h2 ref={heading} tabIndex={-1} className="font-club-display text-2xl font-bold outline-none">
          Cerrar el club
        </h2>
        <p className="mt-2 max-w-[56ch] text-club-soft">
          Si dejas Zaltyko, borramos el club y todos sus datos a los 30 días. Hasta entonces puedes descargarlos y echarte atrás.
        </p>
      </div>
      <ClubButton
        tone="soft"
        className="mt-4 w-full sm:mt-0 sm:w-auto"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        Cerrar el club
      </ClubButton>

      <ClubDialog open={open} onClose={() => !busy && setOpen(false)} label="Cerrar el club">
        <form
          className="p-5 sm:p-7"
          onSubmit={(event) => {
            event.preventDefault();
            if (written && !busy) void change(send("POST", { organizationId, clubName: name }));
          }}
        >
          <h2 className="font-club-display text-2xl font-bold">Cerrar {club.clubName}</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5">
            <li>
              Durante 30 días puedes seguir usándolo y echarte atrás en esta misma página.
              {club.renews ? " Tu plan Club deja de renovarse desde hoy: cuando acabe lo que ya has pagado, el club pasa a Gratis." : ""}
            </li>
            <li>Después borramos las gimnastas, las familias, los grupos, las listas, las cuotas y todo lo demás. No se puede recuperar.</li>
            <li>También las cuentas del equipo y de las familias que no tengan otro club, y la tuya si no tienes ninguno más.</li>
            <li>Descarga antes tus datos. Las cuotas y los pagos te pueden hacer falta para tus cuentas, y no los guardaremos.</li>
          </ul>
          <label htmlFor={field} className="mt-5 block font-semibold">
            Para confirmarlo, escribe el nombre del club: {club.clubName}
          </label>
          <input
            id={field}
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="off"
            className="mt-2 min-h-12 w-full rounded-[14px] border border-club-line bg-club-bg px-4 text-base text-club-ink"
          />
          {failure}
          <div className="mt-5 flex flex-col gap-2 sm:flex-row-reverse sm:justify-start">
            <ClubButton type="submit" tone="danger" disabled={!written || busy}>
              {busy ? "Un momento…" : "Cerrar el club en 30 días"}
            </ClubButton>
            <ClubButton tone="ghost" onClick={() => setOpen(false)} disabled={busy}>
              Volver
            </ClubButton>
          </div>
          <p className="mt-4 text-club-soft">¿Hay algo que podamos arreglar? Escríbenos a {SUPPORT}.</p>
        </form>
      </ClubDialog>
    </section>
  );
}
