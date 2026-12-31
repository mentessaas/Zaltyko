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
