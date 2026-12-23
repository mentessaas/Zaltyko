import type { ButtonHTMLAttributes, ReactNode } from "react";

import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import { cn } from "@/lib/utils";

import { Cloth, groupVars } from "./Leotard";

interface ClassBlockProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "name"> {
  look: LeotardLook;
  name: string;
  /** One line: time and coach in the week, how the list is going today. */
  detail: ReactNode;
  /** Over, or with its list already saved: it steps back. */
  worn?: boolean;
  /** The one open on this screen. */
  current?: boolean;
}

/** A class on the timetable. The parent places it and gives it its size. */
export function ClassBlock({ look, name, detail, worn = false, current = false, className, style, ...props }: ClassBlockProps) {
  return (
    <button
      type="button"
      aria-current={current || undefined}
      style={{ ...groupVars(look), ...style }}
      className={cn(
        "relative isolate min-h-12 overflow-clip rounded-2xl px-3 py-2 text-left leading-tight",
        worn ? "club-worn" : "bg-group text-club-paper",
        current && "shadow-[0_0_0_3px_var(--club-bg),0_0_0_6px_var(--group)]",
        className,
      )}
      {...props}
    >
      <Cloth look={look} />
      <span className="relative block truncate font-club-display text-lg font-bold leading-tight">{name}</span>
      <span className="relative block truncate text-sm">{detail}</span>
    </button>
  );
}
