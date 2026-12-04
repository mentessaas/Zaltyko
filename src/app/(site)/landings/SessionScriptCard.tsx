import { AppHead, TabletFrame } from "@/app/(site)/mat/story/devices";
import { LIBRARY_SAMPLE } from "./library-sample";

const BLOCK_KEYS = [
  "bb_mount_leap_to_arabesque",
  "bb_mount_roundoff_flicflac_to_stand",
  "fx_stride_leap_change_to_wolf",
];

export function SessionScriptCard(): JSX.Element {
  const entries = BLOCK_KEYS.map((key) =>
    LIBRARY_SAMPLE.find((entry) => entry.key === key)
  ).filter((entry) => entry !== undefined);
  return (
    <TabletFrame className="w-full max-w-[520px]">
      <AppHead
        title="Martes · 17:30"
        sub="Escuela GAF · ejemplo con datos ficticios"
      />
      <div className="bg-white px-5 py-5">
        <p className="font-bold">Foco del día: entradas a barra y suelo</p>
        <ol className="mt-4">
          {entries.map((entry, index) => (
            <li
              key={entry.key}
              className="flex gap-4 border-b border-chalk-line py-4"
            >
              <span className="font-display text-3xl font-black tabular text-mat [font-stretch:64%]">
                {index + 1}
              </span>
              <span className="min-w-0 font-semibold">
                {entry.shortName}
                <small className="mt-1 block text-sm font-medium text-ramp-500">
                  {entry.apparatus} · valor {entry.value}
                </small>
              </span>
            </li>
          ))}
        </ol>
        <p className="pt-4 text-xs text-ramp-500">
          Elementos de la biblioteca de Zaltyko.
        </p>
      </div>
    </TabletFrame>
  );
}
