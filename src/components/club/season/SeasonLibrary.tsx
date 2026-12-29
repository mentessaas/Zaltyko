"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";
import type { PersonCatalogResult, PersonElementSummary } from "@/modules/element-library/application/person-reads";
import type { CatalogApparatus, CatalogDiscipline } from "@/modules/element-library/domain/element-library";
import type { App, Sport } from "@/modules/group-season/domain/macro/programme";

import { ClubDialog } from "../ClubDialog";
import { CoachLibrary, ElementSheet, libraryUrl, type LibraryClub } from "../coach/CoachLibrary";
import { ClubIcon } from "../ClubIcon";
import { ClubButton } from "../controls";

const DISCIPLINE: Record<Sport, CatalogDiscipline> = { gaf: "artistic_female", gam: "artistic_male", gr: "rhythmic" };
const APPARATUS: Partial<Record<App, CatalogApparatus>> = {
  VT: "vault",
  UB: "uneven_bars",
  BB: "beam",
  FX: "floor",
  PH: "pommel_horse",
  SR: "rings",
  PB: "parallel_bars",
  HB: "high_bar",
  DB: "body",
};
interface Place {
  sport: Sport;
  app: App;
}
interface Library {
  /** One element, by its number in the Code. */
  open: (place: Place, fig: string) => void;
  /** All the ones of that apparatus, to take one. */
  choose: (place: Place, taken: readonly string[], onTake: (id: string, name: string) => void) => void;
}
const Context = createContext<Library | null>(null);
/** Null where the club does not have the library: then the number is only a number. */
export const useSeasonLibrary = () => useContext(Context);

/** The library of elements, from inside the season of a group: to read what an element is, or to put another one in the plan. */
export function SeasonLibrary({ club, animations, children }: { club: LibraryClub; animations: boolean; children: ReactNode }) {
  const [one, setOne] = useState<{ element: PersonElementSummary | null; failed: string } | null>(null);
  const [choosing, setChoosing] = useState<(Place & { taken: readonly string[]; onTake: (id: string, name: string) => void }) | null>(null);
  const library = useMemo<Library>(
    () => ({
      open: ({ sport, app }, fig) => {
        setOne({ element: null, failed: "" });
        const query = { discipline: DISCIPLINE[sport], apparatus: APPARATUS[app]!, q: fig };
        clubRequest<PersonCatalogResult>(libraryUrl(club, "", query))
          .then(({ elements }) => {
            const element = elements.find(({ figReference }) => figReference === fig) ?? null;
            setOne((now) => now && { element, failed: element ? "" : "Este elemento no está en la biblioteca." });
          })
          .catch((cause: unknown) => setOne((now) => now && { element: null, failed: errorText(cause) }));
      },
      choose: (place, taken, onTake) => setChoosing({ ...place, taken, onTake }),
    }),
    [club]
  );
  const close = () => setOne(null);
  return (
    <Context.Provider value={library}>
      {children}
      <ClubDialog open={Boolean(one)} label={one?.element?.shortName ?? "Elemento"} onClose={close}>
        {one?.element ? (
          <ElementSheet element={one.element} animations={animations} club={club} onClose={close} />
        ) : (
          <div className="flex items-center justify-between gap-3 p-5">
            <p role="status">{one?.failed || "Buscando…"}</p>
            <button type="button" onClick={close} aria-label="Cerrar" className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-club-fill">
              <ClubIcon name="cerrar" />
            </button>
          </div>
        )}
      </ClubDialog>
      <ClubDialog open={Boolean(choosing)} label="Añadir de la biblioteca" onClose={() => setChoosing(null)} className="w-[min(960px,calc(100%-24px))]">
        {choosing ? (
          <div className="grid gap-3 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-2xl font-bold">Añadir de la biblioteca</h2>
              <button type="button" onClick={() => setChoosing(null)} aria-label="Cerrar" className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-club-fill">
                <ClubIcon name="cerrar" />
              </button>
            </div>
            <CoachLibrary
              fixed
              club={club}
              animations={animations}
              disciplines={[DISCIPLINE[choosing.sport]]}
              start={{ discipline: DISCIPLINE[choosing.sport], apparatus: APPARATUS[choosing.app]! }}
              action={({ figReference, shortName }) =>
                !figReference ? null : choosing.taken.includes(figReference) ? (
                  <p className="font-semibold">Ya está en la temporada.</p>
                ) : (
                  <ClubButton
                    onClick={() => {
                      choosing.onTake(`${choosing.sport}:${choosing.app}:${figReference}`, shortName);
                      setChoosing(null);
                    }}
                  >
                    Ponerlo en la temporada
                  </ClubButton>
                )
              }
            />
          </div>
        ) : null}
      </ClubDialog>
    </Context.Provider>
  );
}

/** The numbers of an element in the Code: each one opens its card. */
export function FigCodes({ sport, app, fig }: Place & { fig: string }) {
  const library = useSeasonLibrary();
  if (!library || !APPARATUS[app]) return <>{fig}</>;
  return (
    <>
      {fig.split(/( [+/] )/).map((part, i) =>
        i % 2 ? (
          part
        ) : (
          <button
            key={part}
            type="button"
            aria-label={`Ficha del elemento ${part}`}
            onClick={() => library.open({ sport, app }, part)}
            className="-my-2 inline-flex min-h-11 items-center font-semibold underline decoration-club-line decoration-2 underline-offset-4 hover:decoration-current print:min-h-0 print:no-underline"
          >
            {part}
          </button>
        )
      )}
    </>
  );
}
