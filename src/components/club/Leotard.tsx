import { useId, type CSSProperties } from "react";

import { LEOTARD_SHAPES, initials, type Leotard as LeotardLook } from "@/lib/club-ui/design";
import { cn } from "@/lib/utils";

/** Colours of one group for everything inside: `bg-group`, `text-group`, the cloth. */
export function groupVars({ color }: LeotardLook): CSSProperties {
  return { "--group": color.base, "--group-light": color.light } as CSSProperties;
}

interface LeotardProps {
  look: LeotardLook;
  /** Whose leotard it is: writes the initials. */
  name?: string;
  /** Only the dashed outline: the gymnast is not here. */
  empty?: boolean;
  className?: string;
}

/** Decorative on purpose: the name or the group is always written next to it. */
export function Leotard({ look, name, empty = false, className }: LeotardProps) {
  const clip = `club-leotard-${useId().replace(/:/g, "")}`;
  const outline = LEOTARD_SHAPES[look.shape];
  const box = cn("block aspect-[64/72] w-10 shrink-0 overflow-visible", className);

  if (empty) {
    return (
      <svg viewBox="0 0 64 72" aria-hidden="true" className={cn(box, "text-club-soft")}>
        <path d={outline} fill="none" stroke="currentColor" strokeWidth={2} strokeDasharray="4 4" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 64 72" aria-hidden="true" className={box}>
      <clipPath id={clip}>
        <path d={outline} />
      </clipPath>
      {/* At night a dark leotard would melt into the background. */}
      <path d={outline} fill={look.color.base} strokeWidth={2} className="club-leotard-edge" />
      <path d={look.cut.path} fill={look.color.light} clipPath={`url(#${clip})`} />
      {name ? (
        <text
          x={32}
          y={38}
          textAnchor="middle"
          fill="#ffffff"
          stroke={look.color.base}
          strokeWidth={7}
          strokeLinejoin="round"
          paintOrder="stroke"
          className="font-club-display text-[19px] font-bold"
        >
          {initials(name)}
        </text>
      ) : null}
    </svg>
  );
}

/** The group's cut as cloth. Goes first inside a `relative overflow-clip` surface. */
export function Cloth({ look }: { look: LeotardLook }) {
  return (
    <svg
      viewBox="0 0 64 72"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className="club-cloth pointer-events-none absolute inset-0 h-full w-full"
    >
      <path d={look.cut.path} />
    </svg>
  );
}
