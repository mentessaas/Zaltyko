import { cn } from "@/lib/utils";

import { RHYTHMIC_BALANCE_SYMBOLS } from "@/modules/element-library/symbols/rhythmic-balances";
import { RHYTHMIC_JUMP_SYMBOLS, type SymbolStroke } from "@/modules/element-library/symbols/rhythmic-jumps";
import { RHYTHMIC_ROTATION_SYMBOLS } from "@/modules/element-library/symbols/rhythmic-rotations";

const COLOUR: Record<SymbolStroke[0], string> = {
  body: "stroke-current",
  turn: "stroke-[#d31a5b] dark:stroke-[#ff8fb5]",
  ring: "stroke-[#6d3fc4] dark:stroke-[#c3a8ff]",
  mark: "stroke-[#2340d9] dark:stroke-[#a9b6ff]",
};

// ponytail: every symbol travels with the page (8 KB for 139); load them by edition when artistic arrives.
export const ELEMENT_SYMBOLS: Readonly<Record<string, readonly SymbolStroke[]>> = {
  ...RHYTHMIC_JUMP_SYMBOLS,
  ...RHYTHMIC_BALANCE_SYMBOLS,
  ...RHYTHMIC_ROTATION_SYMBOLS,
};

export const hasElementSymbol = (elementKey: string | undefined): elementKey is string =>
  Boolean(elementKey && Object.hasOwn(ELEMENT_SYMBOLS, elementKey));

/** What a judge writes for this element. It goes next to its name, which is what is read aloud. */
export function ElementSymbol({ elementKey, className }: { elementKey: string | undefined; className?: string }) {
  if (!hasElementSymbol(elementKey)) return null;
  return (
    <svg
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
      fill="none"
      strokeWidth="4.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      data-symbol={elementKey}
      className={cn("shrink-0", className)}
    >
      {ELEMENT_SYMBOLS[elementKey]!.map(([role, path], index) => (
        <path key={index} d={path} className={COLOUR[role]} />
      ))}
    </svg>
  );
}
