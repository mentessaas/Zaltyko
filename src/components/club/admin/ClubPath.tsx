import Link from "next/link";

import type { Leotard as Look } from "@/lib/club-ui/design";
import { type DeskClub, STEPS, stepOf } from "@/modules/admin-desk/domain/desk";

import { Leotard } from "../Leotard";
import { clubPath } from "./looks";

/** So many on a step; the rest are in Clubes. */
const ON_A_STEP = 6;

/** Five steps, each higher than the one before, and every club standing on the last one it has taken. */
export function ClubPath({ clubs, looks }: { clubs: readonly DeskClub[]; looks: ReadonlyMap<string, Look> }) {
  return (
    <ol className="grid gap-2 lg:grid-cols-5 lg:items-end lg:gap-2.5">
      {STEPS.map(({ id, name }, index) => {
        const here = clubs.filter((club) => stepOf(club) === index);
        return (
          <li key={id} className="grid gap-2">
            {here.length ? (
              <ul className="order-2 flex flex-wrap gap-1.5 pl-4 lg:order-none lg:grid lg:gap-1 lg:pl-0">
                {here.slice(0, ON_A_STEP).map((club) => (
                  <li key={club.id} className="min-w-0">
                    <Link
                      href={clubPath(club.id)}
                      className="flex min-h-12 min-w-0 items-center gap-2 rounded-[14px] px-2 font-semibold leading-tight hover:bg-club-fill"
                    >
                      <Leotard look={looks.get(club.id)!} className="w-8 shrink-0" />
                      <span className="min-w-0 break-words">{club.name}</span>
                    </Link>
                  </li>
                ))}
                {here.length > ON_A_STEP ? <li className="px-2 text-club-soft">y {here.length - ON_A_STEP} más</li> : null}
              </ul>
            ) : null}
            <div
              className="flex min-h-14 items-center justify-between gap-3 rounded-[18px] px-4 text-white lg:flex-col lg:items-start lg:justify-end lg:py-4 lg:[min-height:var(--rise)]"
              style={{
                backgroundColor: `color-mix(in srgb, #08754a ${40 + index * 15}%, #26305e)`,
                // The stairs are only seen side by side.
                ["--rise" as string]: `${76 + index * 34}px`,
              }}
            >
              <span className="font-semibold leading-tight">{name}</span>
              <b className="font-club-display text-2xl font-bold tabular-nums">{here.length}</b>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
