"use client";

import { cn } from "@/lib/utils";
import { useStory } from "./StoryProvider";
import {
  GYMNASTS_AFTER_IMPORT,
  GYMNASTS_BEFORE_IMPORT,
  IMPORT_ROWS,
} from "./story-state";
import { AppHead, TabletFrame } from "./devices";

export function ImportPiece(): JSX.Element {
  const { state, dispatch } = useStory();
  const imported = state.imported;
  return (
    <TabletFrame className="w-full max-w-[560px]">
      <AppHead
        title="gimnastas.xlsx"
        sub="Vista previa · ejemplo con datos ficticios"
      />
      <div className="flex items-center gap-4 border-b-[3px] border-mat-night bg-white px-5 py-4">
        <p
          aria-live="polite"
          className="font-display text-[5.5rem] font-black leading-[0.9] tabular text-mat [font-stretch:64%]"
        >
          {imported ? GYMNASTS_AFTER_IMPORT : GYMNASTS_BEFORE_IMPORT}
        </p>
        <p className="font-bold leading-tight">
          gimnastas en la academia
          <span className="mt-1 block text-sm font-medium text-ramp-500">
            {imported ? "3 gimnastas creadas" : "4 filas leídas, 1 duplicada"}
          </span>
        </p>
      </div>
      <div
        role="region"
        aria-label="Vista previa de la importación"
        tabIndex={0}
        className="overflow-x-auto bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-mat"
      >
        <table className="w-full text-left text-sm sm:min-w-[440px]">
          <thead>
            <tr className="bg-chalk text-xs uppercase tracking-wide text-ramp-600">
              <th className="border-b border-chalk-line px-[14px] py-2.5">
                Gimnasta
              </th>
              <th className="hidden border-b border-chalk-line px-[14px] py-2.5 sm:table-cell">
                Nacimiento
              </th>
              <th className="border-b border-chalk-line px-[14px] py-2.5">
                Grupo
              </th>
              <th className="border-b border-chalk-line px-[14px] py-2.5">
                Resultado
              </th>
            </tr>
          </thead>
          <tbody>
            {IMPORT_ROWS.map((row) => (
              <tr
                key={row.name}
                className={cn(
                  "border-b border-chalk-line",
                  row.duplicate && "bg-ochre-wash text-ramp-500"
                )}
              >
                <td className="whitespace-nowrap px-[14px] py-[13px]">
                  {row.name}
                </td>
                <td className="hidden whitespace-nowrap px-[14px] py-[13px] sm:table-cell">
                  {row.birthDate}
                </td>
                <td className="px-[14px] py-[13px] sm:whitespace-nowrap">
                  {row.group}
                </td>
                <td className="whitespace-nowrap px-[14px] py-[13px]">
                  <span
                    className={cn(
                      "inline-flex h-[26px] items-center rounded-sm px-2 text-xs font-extrabold uppercase tracking-wide",
                      row.duplicate
                        ? "border border-ochre-line bg-ochre-wash text-ochre-ink"
                        : imported
                          ? "bg-mat-wash text-mat-deep"
                          : "border border-ramp-400 text-ramp-600"
                    )}
                  >
                    {row.duplicate
                      ? "Duplicada"
                      : imported
                        ? "Creada"
                        : "Se crea"}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="px-[18px] py-4">
        <button
          type="button"
          onClick={() => dispatch({ type: "toggle_import" })}
          className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-mat px-[18px] text-[0.9375rem] font-extrabold text-white hover:bg-mat-deep"
        >
          {imported ? "Deshacer" : "Importar 3 gimnastas"}
        </button>
        <p className="mt-2 text-xs text-ramp-500">
          La duplicada no se crea de nuevo.
        </p>
      </div>
    </TabletFrame>
  );
}
