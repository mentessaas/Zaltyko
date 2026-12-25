import type { CoachPlanSummary } from "@/modules/coach-account/domain/coach-account";

import { ClubIcon } from "../ClubIcon";
import { Cloth, groupVars } from "../Leotard";
import { apparatusWord, planLook, planSize } from "./words";

/** For the link or the button that is one of her plans. */
export const planCard = (plan: CoachPlanSummary) => ({
  style: groupVars(planLook(plan.apparatus)),
  className:
    "club-edge relative isolate flex h-full min-h-[170px] w-full flex-col overflow-clip rounded-[26px] bg-group p-5 text-left text-club-paper [--club-focus-offset:3px] [--club-focus:var(--club-ink)]",
});

/** One of her plans, in the leotard of its first apparatus. */
export function PlanFace({ plan, as: Title = "h2" }: { plan: CoachPlanSummary; as?: "h2" | "h3" }) {
  return (
    <>
      <Cloth look={planLook(plan.apparatus)} />
      <Title className="relative break-words text-2xl font-bold leading-tight">{plan.title}</Title>
      {plan.focus ? <p className="relative mt-1.5 line-clamp-2">{plan.focus}</p> : null}
      <p className="relative mt-auto flex items-end justify-between gap-3 pt-4 text-[15px] font-semibold">
        <span>
          {plan.apparatus.length ? `${plan.apparatus.map(apparatusWord).join(", ")}. ` : ""}
          {planSize(plan.blocks, plan.minutes)}
        </span>
        <ClubIcon name="siguiente" className="shrink-0 -rotate-90" />
      </p>
    </>
  );
}
