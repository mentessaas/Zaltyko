import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";

import { LEOTARD_COLORS, LEOTARD_CUTS, type Leotard as LeotardLook } from "@/lib/club-ui/design";
import { cn } from "@/lib/utils";

import { groupVars, Leotard } from "./Leotard";

const button = cva(
  "inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-[14px] px-5 py-2.5 text-center text-base font-bold transition-transform duration-100 active:scale-[0.96] disabled:pointer-events-none disabled:opacity-55",
  {
    variants: {
      tone: {
        /** The one thing to do on the screen. */
        go: "bg-club-go text-club-go-ink",
        soft: "bg-club-fill text-club-ink hover:bg-club-fill-2",
        ghost: "px-3.5 text-current underline-offset-4 hover:underline",
        /** On top of a group's cloth. */
        onGroup: "bg-club-paper text-club-paper-ink",
        danger: "bg-club-due text-club-bg",
      },
    },
    defaultVariants: { tone: "go" },
  }
);

interface ClubButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof button> {
  asChild?: boolean;
}

export const ClubButton = forwardRef<HTMLButtonElement, ClubButtonProps>(function ClubButton(
  { tone, asChild = false, className, type = "button", ...props },
  ref
) {
  const Comp = asChild ? Slot : "button";
  return <Comp ref={ref} {...(asChild ? {} : { type })} className={cn(button({ tone }), className)} {...props} />;
});

interface SegmentedProps<T extends string> {
  /** Says what is being chosen; read aloud, not shown. */
  label: string;
  options: readonly { value: T; label: ReactNode }[];
  value: T | null;
  onChange: (value: T) => void;
  onGroup?: boolean;
  disabled?: boolean;
  className?: string;
}

/** A choice between two to four short words. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  onGroup = false,
  disabled = false,
  className,
}: SegmentedProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn("inline-flex flex-wrap gap-0.5 rounded-xl p-[3px]", !onGroup && "bg-club-fill", className)}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          disabled={disabled}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={cn(
            "min-h-11 rounded-[10px] px-3.5 py-1.5 text-[15px] font-semibold",
            option.value === value && (onGroup ? "bg-club-paper text-club-paper-ink" : "bg-club-ink text-club-bg")
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

interface GroupChipProps {
  name: string;
  look?: LeotardLook;
  /** A number or a short fact: gymnasts, money still owed. */
  detail?: ReactNode;
  pressed: boolean;
  onClick: () => void;
}

/** Filters a list by group. Without a leotard it is the "all" chip. */
export function GroupChip({ name, look, detail, pressed, onClick }: GroupChipProps) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      style={look && groupVars(look)}
      className={cn(
        "inline-flex min-h-12 max-w-full shrink-0 items-center gap-2 rounded-[14px] px-4 text-left font-semibold",
        look && "pl-2.5",
        !pressed
          ? "bg-club-fill text-club-ink hover:bg-club-fill-2"
          : look
            ? "bg-group text-club-paper"
            : "bg-club-ink text-club-bg"
      )}
    >
      {look ? <Leotard look={look} className={cn("w-7", pressed && "rounded-lg bg-club-paper p-0.5")} /> : null}
      {name}
      {detail != null ? <small className="text-sm font-medium">{detail}</small> : null}
    </button>
  );
}

interface LeotardPickerProps {
  look: LeotardLook;
  onChange: (look: LeotardLook) => void;
}

/** The club dresses each group: a colour and a cut. */
export function LeotardPicker({ look, onChange }: LeotardPickerProps) {
  // A shadow, not a ring: the focus rule in club.css clears rings.
  const chosen = "aria-pressed:shadow-[0_0_0_3px_var(--club-ink)] [--club-focus-offset:5px]";
  return (
    <div className="grid gap-5">
      <div role="group" aria-label="Color" className="grid gap-2">
        <span aria-hidden="true" className="font-semibold">
          Color
        </span>
        <div className="grid w-fit grid-cols-4 gap-2 sm:grid-cols-8">
          {LEOTARD_COLORS.map((color) => (
            <button
              key={color.id}
              type="button"
              aria-label={color.name}
              title={color.name}
              aria-pressed={color.id === look.color.id}
              onClick={() => onChange({ ...look, color })}
              className={cn("h-12 w-12 rounded-full border-4 border-club-bg", chosen)}
              style={{ background: `linear-gradient(135deg, ${color.base} 50%, ${color.light} 50%)` }}
            />
          ))}
        </div>
      </div>
      <div role="group" aria-label="Corte" className="grid gap-2">
        <span aria-hidden="true" className="font-semibold">
          Corte
        </span>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
          {LEOTARD_CUTS.map((cut) => (
            <button
              key={cut.id}
              type="button"
              aria-pressed={cut.id === look.cut.id}
              onClick={() => onChange({ ...look, cut })}
              className={cn(
                "grid justify-items-center gap-1 rounded-[14px] p-2 text-sm font-medium hover:bg-club-fill aria-pressed:bg-club-fill",
                chosen
              )}
            >
              <Leotard look={{ ...look, cut }} className="w-9" />
              {cut.name}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
