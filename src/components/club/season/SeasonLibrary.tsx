"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";
import type { PersonCatalogResult, PersonElementSummary } from "@/modules/element-library/application/person-reads";
import type { CatalogApparatus, CatalogDiscipline } from "@/modules/element-library/domain/element-library";
import { writtenApps } from "@/modules/group-season/domain/macro/own";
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
type Take = (id: string, name: string) => void;
/** An element that comes from the library, to be put in this season: the apparatus as the library calls it, and its number. */
export interface Arriving {
  apparatus: string;
  fig: string;
  sport: Sport;
  /** The numbers that the season has already. */
  taken: readonly string[];
  /** Missing where the season cannot be changed now. */
  onTake?: Take;
  /** What to do with the address that brought it here. */
  onSeen: () => void;
}
const placeOfApparatus = (apparatus: string) => (Object.keys(APPARATUS) as App[]).find((app) => APPARATUS[app] === apparatus);
interface Library {
  /** One element, by its number in the Code. */
  open: (place: Place, fig: string) => void;
  /** All the ones of that apparatus, to take one. */
  choose: (place: Place, taken: readonly string[], onTake: Take) => void;
}
const Context = createContext<Library | null>(null);
/** Null where the club does not have the library: then the number is only a number. */
export const useSeasonLibrary = () => useContext(Context);

/** The library of elements, from inside the season of a group: to read what an element is, or to put another one in the plan. */
export function SeasonLibrary({ club, animations, arriving, children }: { club: LibraryClub; animations: boolean; arriving?: Arriving; children: ReactNode }) {
  const [one, setOne] = useState<{ element: PersonElementSummary | null; failed: string } | null>(null);
  const [choosing, setChoosing] = useState<(Place & { taken: readonly string[]; onTake: Take }) | null>(null);
  /** The one that came from the library is still on the screen. */
  const [offered, setOffered] = useState(false);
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
  const close = () => {
    setOne(null);
    if (offered) arriving?.onSeen();
    setOffered(false);
  };
  const place = arriving && placeOfApparatus(arriving.apparatus);
  /** One of another sport has nothing to do here. */
  const came = place && writtenApps(arriving.sport).includes(place) ? place : undefined;
  const { sport: ofSport, fig: ofFig } = arriving ?? {};
  useEffect(() => {
    if (!came || !ofSport || !ofFig) return;
    setOffered(true);
    library.open({ sport: ofSport, app: came }, ofFig);
  }, [library, came, ofSport, ofFig]);
  const take = (place: Place, { figReference, shortName }: PersonElementSummary, taken: readonly string[], onTake: Take | undefined, after: () => void) =>
    !figReference ? null : !onTake ? (
      <p className="font-semibold">Esta temporada ahora no se puede cambiar.</p>
    ) : taken.includes(figReference) ? (
      <p className="font-semibold">Ya está en la temporada.</p>
    ) : (
      <ClubButton
        onClick={() => {
          onTake(`${place.sport}:${place.app}:${figReference}`, shortName);
          after();
        }}
      >
        Ponerlo en la temporada
      </ClubButton>
    );
  return (
    <Context.Provider value={library}>
      {children}
      <ClubDialog open={Boolean(one)} label={one?.element?.shortName ?? "Elemento"} onClose={close}>
        {one?.element ? (
          <ElementSheet element={one.element} animations={animations} club={club} onClose={close}>
            {offered && arriving && came ? take({ sport: arriving.sport, app: came }, one.element, arriving.taken, arriving.onTake, close) : null}
          </ElementSheet>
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
              action={(element) => take(choosing, element, choosing.taken, choosing.onTake, () => setChoosing(null))}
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
