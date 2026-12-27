import { cn } from "@/lib/utils";

/** Short words to choose one, without a list to open. */
export function Chips<T extends string>({
  label,
  shown = false,
  wrap = false,
  options,
  value,
  onChange,
}: {
  label: string;
  shown?: boolean;
  /** All of them in sight on a phone, instead of in one line that slides. */
  wrap?: boolean;
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label}>
      {shown ? (
        <p aria-hidden="true" className="mb-1.5 text-[15px] text-club-soft">
          {label}
        </p>
      ) : null}
      <div className={cn("flex gap-1.5 py-0.5", wrap ? "flex-wrap" : "-mx-4 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0")}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={option.value === value}
            onClick={() => onChange(option.value)}
            className="min-h-11 shrink-0 rounded-[14px] bg-club-bg px-3.5 font-semibold aria-pressed:bg-club-ink aria-pressed:text-club-bg"
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Step({ label, sign, onClick }: { label: string; sign: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="grid h-14 w-14 place-items-center rounded-full bg-club-bg font-club-display text-[28px] font-bold leading-none"
    >
      {sign}
    </button>
  );
}
