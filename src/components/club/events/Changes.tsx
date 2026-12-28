import type { EventChange } from "@/modules/club-events/application/shared";

import { longDay } from "../gymnasts/facts";
import { Piece } from "./EventHead";
import { changedTitle, changedWord, changeText } from "./words";

/** What the organiser has changed since she read it: what it was and what it is now. */
export function Changes({
  changes,
  cancelled,
  currency,
}: {
  changes: readonly EventChange[];
  cancelled: boolean;
  currency: string;
}) {
  if (!changes.length) return null;
  return (
    <Piece title={cancelled ? "Se ha cancelado" : changedTitle(changes)}>
      <ul className="mt-3 grid gap-3">
        {changes.map((one) => (
          <li
            key={one.at}
            className="grid gap-0.5 sm:grid-cols-[150px_minmax(0,1fr)] sm:gap-4"
          >
            <span className="text-club-soft">{longDay(one.at)}</span>
            <span className="min-w-0 break-words font-medium">
              {one.changes.map((change) => (
                <span key={change.field} className="block">
                  <Changed change={change} currency={currency} />
                </span>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </Piece>
  );
}

function Changed({
  change,
  currency,
}: {
  change: EventChange["changes"][number];
  currency: string;
}) {
  const { now, before } = changeText(change, currency);
  const word = changedWord(change.field);
  return (
    <>
      {before === null
        ? null
        : `${word.charAt(0).toUpperCase()}${word.slice(1)}: `}
      <b className="font-semibold">{now}</b>
      {before === null ? null : (
        <span className="text-club-soft"> (antes, {before})</span>
      )}
    </>
  );
}
