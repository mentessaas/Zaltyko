import dynamic from "next/dynamic";

import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import { cn } from "@/lib/utils";
import type { CoachPlanBlock } from "@/modules/coach-account/domain/coach-account";

import { ClubIcon } from "../ClubIcon";
import { apparatusWord, kindWord, planLook } from "../coach/words";
import { Cloth, groupVars } from "../Leotard";
import { ElementSymbol, hasElementSymbol } from "@/components/element-library/ElementSymbol";

const PartExercises = dynamic(() => import("./PartExercises").then((module) => module.PartExercises), { ssr: false });

/**
 * The parts of a class, to read in the gym or on paper. The ones with an apparatus are dressed: in her own plans
 * each apparatus has its leotard; in a club the leotard is always the one of the group.
 */
export function PlanParts<Block extends CoachPlanBlock & { done?: boolean }>({
  blocks,
  look,
  explain = false,
  onDone,
}: {
  blocks: readonly Block[];
  look?: LeotardLook;
  /** «Prepárame la clase» is on: what is in its library can be read from here. */
  explain?: boolean;
  /** Once the class has begun: a tap says that the part is done, and another one that it is not. */
  onDone?: (block: Block) => void;
}) {
  return (
    <ol className="mt-5 grid gap-3 lg:mt-7 print:gap-0">
      {blocks.map((block, index) => {
        const dress = block.apparatus ? (look ?? planLook([block.apparatus])) : null;
        const title = `${kindWord(block.kind)}${block.apparatus ? `, ${apparatusWord(block.apparatus).toLowerCase()}` : ""}`;
        return (
          <li
            key={index}
            style={dress ? groupVars(dress) : undefined}
            className={cn(
              "relative isolate grid grid-cols-[64px_minmax(0,1fr)] items-start gap-4 overflow-clip rounded-[22px] p-4 sm:p-5 lg:grid-cols-[96px_minmax(0,1fr)] print:break-inside-avoid print:rounded-none print:border-t print:border-black/30 print:bg-transparent print:px-0 print:text-black",
              onDone && "grid-cols-[52px_minmax(0,1fr)_auto] lg:grid-cols-[96px_minmax(0,1fr)_auto]",
              // What is over steps back: the next one is the one in colour.
              block.done
                ? dress
                  ? "club-worn"
                  : "bg-club-fill text-club-soft"
                : dress
                  ? "club-edge bg-group text-club-paper [--club-focus:#ffffff]"
                  : "bg-club-fill"
            )}
          >
            {dress ? (
              <span className="absolute inset-0 -z-10 print:hidden">
                <Cloth look={dress} />
              </span>
            ) : null}
            <p className="relative font-club-display text-[28px] font-bold leading-none lg:text-[36px]">
              {block.durationMinutes ? (
                <>
                  {block.durationMinutes}
                  <span className="block text-sm font-medium [font-family:inherit]">min</span>
                </>
              ) : (
                index + 1
              )}
            </p>
            <div className="relative min-w-0">
              <h2 className="text-[17px] font-semibold [font-family:inherit]">{title}</h2>
              <p className="mt-1 whitespace-pre-line break-words text-xl leading-snug">{block.content}</p>
              {block.catalogLink ? (
                <div className="mt-2 flex items-center gap-3">
                  {hasElementSymbol(block.catalogLink.elementKey) ? (
                    <span className="rounded-2xl bg-club-bg p-1.5 text-club-ink">
                      <ElementSymbol elementKey={block.catalogLink.elementKey} className="h-14 w-14" />
                    </span>
                  ) : null}
                  <p>
                    <span className={hasElementSymbol(block.catalogLink.elementKey) ? "sr-only" : undefined}>De la biblioteca: </span>
                    {block.catalogLink.name}
                    {block.catalogLink.status === "withdrawn" ? " (ya no está)" : ""}
                  </p>
                </div>
              ) : null}
              {explain ? <PartExercises content={block.content} /> : null}
              {block.done && !onDone ? <p className="mt-1.5 font-semibold">Hecho</p> : null}
            </div>
            {onDone ? (
              <button
                type="button"
                aria-pressed={Boolean(block.done)}
                aria-label={`Hecho: ${title}, ${block.content}`}
                onClick={() => onDone(block)}
                className={cn(
                  "relative grid h-14 w-14 place-items-center self-center rounded-full border-[3px] transition-transform duration-100 active:scale-[0.94]",
                  dress && !block.done
                    ? "border-club-paper"
                    : "border-club-ink aria-pressed:bg-club-ink aria-pressed:text-club-bg"
                )}
              >
                <ClubIcon name="hecho" className={cn("h-7 w-7", !block.done && "opacity-0")} />
              </button>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
