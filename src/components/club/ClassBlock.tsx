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
  /** Narrow and tall, as in the week: the whole name, on as many lines as it needs. */
  wrap?: boolean;
}

/** A class on the timetable. The parent places it and gives it its size. */
export function ClassBlock({ look, name, detail, worn = false, current = false, wrap = false, className, style, ...props }: ClassBlockProps) {
  return (
    <button
      type="button"
      aria-current={current || undefined}
      style={{ ...groupVars(look), ...style }}
      className={cn(
        "club-edge relative isolate min-h-12 overflow-clip rounded-2xl py-2 text-left leading-tight",
        wrap ? "flex flex-col px-2.5" : "px-3",
        worn ? "club-worn" : "bg-group text-club-paper",
        current && "shadow-[0_0_0_3px_var(--club-bg),0_0_0_6px_var(--group)]",
        className,
      )}
      {...props}
    >
      <Cloth look={look} />
      <span
        className={cn(
          "relative block font-club-display font-bold leading-tight",
          wrap ? "w-full hyphens-auto break-words text-base" : "truncate text-lg",
        )}
      >
        {name}
      </span>
      <span className={cn("relative block text-sm", wrap ? "w-full break-words" : "truncate")}>{detail}</span>
    </button>
  );
}
