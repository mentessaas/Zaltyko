"use client";

import { useMemo } from "react";

import type { CatalogDiscipline } from "@/modules/element-library/domain/element-library";
import type { CatalogElementCard } from "@/modules/element-library/domain/library-requests";

import { CoachLibrary } from "../coach/CoachLibrary";
import { EmptyStage } from "../EmptyStage";
import { ElementNote, type ElementSeason } from "./ElementNote";

/** The library as a club sees it: the one of a coach, with the notes of the club and the seasons of its groups. */
export function ClubLibrary({
  organizationId,
  locationId,
  disciplines,
  animations = false,
  seasons = [],
}: {
  organizationId: string;
  locationId: string;
  /** The ones with a published edition, first what the club trains. */
  disciplines: readonly CatalogDiscipline[];
  animations?: boolean;
  seasons?: ReadonlyArray<ElementSeason & { discipline: string }>;
}) {
  const club = useMemo(() => ({ organizationId, locationId }), [organizationId, locationId]);
  if (!disciplines.length) {
    return (
      <EmptyStage of="entrenadora" as="h1" title="Aquí estarán los elementos">
        <p>Los estamos revisando uno a uno. Salen en cuanto están bien.</p>
      </EmptyStage>
    );
  }
  return (
    <CoachLibrary
      as="h1"
      disciplines={disciplines}
      animations={animations}
      club={club}
      details={(card, { onNote, onReload }) => {
        const own = card as CatalogElementCard;
        return (
          <ElementNote
            key={own.note?.revision ?? 0}
            scope={club}
            card={own}
            seasons={seasons.filter(({ discipline }) => discipline === own.discipline)}
            onSaved={onNote}
            onReload={onReload}
          />
        );
      }}
    />
  );
}
