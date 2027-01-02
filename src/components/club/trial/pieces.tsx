import { useEffect, useRef } from "react";

import type { TrialDay } from "@/modules/trial-booking/domain/booking";

const chip = "min-h-12 rounded-[14px] bg-club-bg px-4 py-1.5 text-left font-semibold hover:bg-club-fill-2 aria-pressed:bg-club-ink aria-pressed:text-club-bg";

/** «miércoles 13 de enero», with its hour under it. */
export function DayChips({ label, days, value, onPick }: { label: string; days: readonly TrialDay[]; value: string | null; onPick: (sessionId: string) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {days.map(({ sessionId, day, time }) => (
        <button key={sessionId} type="button" aria-pressed={value === sessionId} onClick={() => onPick(sessionId)} className={chip}>
          <span className="block first-letter:uppercase">{day}</span>
          <span className="block font-medium">{time}</span>
        </button>
      ))}
    </div>
  );
}

export const Problem = ({ children }: { children: string }) => (children ? <p role="alert" className="font-semibold text-club-due">{children}</p> : null);

/** The title of a page says what has just happened, and the button may be far below it: when the state changes, it is brought into view and read out. */
export function useTitleAfter(state: string) {
  const was = useRef(state);
  useEffect(() => {
    if (was.current === state) return;
    was.current = state;
    const title = document.querySelector("h1");
    title?.setAttribute("tabindex", "-1");
    title?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [state]);
}
