"use client";

import { useMemo } from "react";

import { ClubDialog } from "@/components/club/ClubDialog";
import { ClubIcon } from "@/components/club/ClubIcon";
import { CoachLibrary } from "@/components/club/coach/CoachLibrary";
import { ClubButton } from "@/components/club/controls";
import {
  CATALOG_APPARATUS,
  CATALOG_APPARATUS_BY_DISCIPLINE,
  type CatalogApparatus,
  type CatalogDiscipline,
} from "@/modules/element-library/domain/element-library";

/** Lo que recibe quien abre el selector al elegir un elemento. */
export type CatalogPickerElement = {
  id: string;
  name: string;
  shortName: string;
  apparatus: CatalogApparatus;
};

export type CatalogElementPickerProps = {
  organizationId: string;
  locationId: string;
  discipline: CatalogDiscipline;
  /** Aparato con el que se abre el filtro; null muestra todos los de la disciplina. */
  apparatus: string | null;
  onSelect: (element: CatalogPickerElement) => void;
  onClose: () => void;
  /** Título del diálogo; por defecto, el de las plantillas de niveles. */
  title?: string;
  /** Texto tras la disciplina; por defecto, el de las plantillas de niveles. */
  description?: string;
};

const DEFAULT_TITLE = "Elige un elemento";
const DEFAULT_DESCRIPTION = "Entra con su nombre corto, que luego puedes cambiar.";

function isCatalogApparatus(value: string | null): value is CatalogApparatus {
  return value !== null && (CATALOG_APPARATUS as readonly string[]).includes(value);
}

/**
 * The library in a window, to choose one element: only reviewed ones of the
 * published edition. The levels and the parts of a plan use it.
 */
export function CatalogElementPicker({
  organizationId,
  locationId,
  discipline,
  apparatus: initial,
  onSelect,
  onClose,
  title = DEFAULT_TITLE,
  description = DEFAULT_DESCRIPTION,
}: CatalogElementPickerProps) {
  const club = useMemo(() => ({ organizationId, locationId }), [organizationId, locationId]);
  const options = CATALOG_APPARATUS_BY_DISCIPLINE[discipline] as readonly CatalogApparatus[];
  const apparatus = isCatalogApparatus(initial) && options.includes(initial) ? initial : options[0]!;
  return (
    <ClubDialog open onClose={onClose} label={title} className="m-auto max-h-[calc(100dvh-24px)] w-[min(760px,calc(100%-24px))]">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 p-4 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[28px] font-bold">{title}</h2>
            <p className="mt-1 text-club-soft">{description}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-club-fill">
            <ClubIcon name="cerrar" />
          </button>
        </div>
        <CoachLibrary
          disciplines={[discipline]}
          start={{ discipline, apparatus }}
          animations={false}
          club={club}
          action={(element) => (
            <ClubButton onClick={() => onSelect({ id: element.id, name: element.name, shortName: element.shortName, apparatus: element.apparatus })}>
              Añadir este
            </ClubButton>
          )}
        />
      </div>
    </ClubDialog>
  );
}
