import type { ReactNode } from "react";

import { ClubIcon } from "../ClubIcon";

/** The rule, what to know of its source, its name and its address. */
export type Source = readonly [rule: string, note: string, name: string, href: string];

/** What a document says, and what is only ours: she has to know which is which. */
export function SeasonSources({ title = "De dónde sale el reparto", ours, sources }: { title?: string; ours: ReactNode; sources: readonly Source[] }) {
  return (
    <details className="mt-9 rounded-[22px] bg-club-fill p-4 sm:p-5 print:hidden">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-xl font-bold [&::-webkit-details-marker]:hidden">
        {title}
        <ClubIcon name="siguiente" />
      </summary>
      <div className="mt-3 max-w-[76ch] text-lg">
        <b className="font-semibold">Lo propone Zaltyko, y es donde más falta hace tu ojo:</b> {ours}
      </div>
      <ul className="mt-4 grid gap-x-10 gap-y-4 md:grid-cols-2">
        {sources.map(([rule, note, name, href]) => (
          <li key={rule}>
            <b className="block font-semibold">{rule}</b>
            <span className="text-club-soft">
              {note ? `${note} ` : ""}
              <a href={href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
                {name}
              </a>
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}
