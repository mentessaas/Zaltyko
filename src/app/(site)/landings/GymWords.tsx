import { SPANISH_GYM_WORDS } from "./landing-copy";

export function GymWords(): JSX.Element {
  return (
    <>
      <ul className="flex flex-wrap gap-3">
        {SPANISH_GYM_WORDS.map(({ word, entries }) => (
          <li
            key={word}
            className="rounded-sm bg-white px-4 py-3 text-mat-night"
          >
            <span className="font-display text-[clamp(1.75rem,3vw,2.75rem)] font-black uppercase leading-none [font-stretch:64%]">
              {word}
            </span>
            <small className="mt-1 block text-sm font-semibold text-ramp-600">
              en {entries} fichas
            </small>
          </li>
        ))}
      </ul>
      <p className="mt-5 text-sm text-white/80">
        Fichas de la biblioteca que usan cada palabra.
      </p>
    </>
  );
}
