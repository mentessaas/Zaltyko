"use client";

import { useState } from "react";

import { clubRequest } from "@/lib/club-ui/request";
import type { SavedCoachPlan } from "@/modules/coach-account/application/coach-account";
import { NO_GYMNAST_NAMES, type CoachPlan } from "@/modules/coach-account/domain/coach-account";
import type { CatalogDiscipline } from "@/modules/element-library/domain/element-library";
import type { PlanDiscipline } from "@/modules/session-plans/domain/session-plan";

import { PlanForm, type BuilderStart } from "../plan/PlanForm";

export interface PlanEditorProps {
  /** Null for a new one. */
  plan: CoachPlan | null;
  /** What she coaches. */
  disciplines: readonly PlanDiscipline[];
  /** The disciplines with a library, or none if it is off. */
  library: readonly CatalogDiscipline[];
  animations: boolean;
  /** «Prepárame la clase» is on. */
  builder?: BuilderStart;
  onSaved: (id: string) => void;
  onCancel?: () => void;
}

/** One of her own plans, which no club sees. */
export function PlanEditor({ plan, onSaved, ...form }: PlanEditorProps) {
  // The same key until it is saved: a second tap does not write a second plan.
  const [requestId] = useState(() => crypto.randomUUID());
  return (
    <PlanForm
      {...form}
      plan={plan}
      noteLabel="Notas para ti"
      noteHint={NO_GYMNAST_NAMES}
      onSave={async (draft) => {
        const saved = await clubRequest<SavedCoachPlan>(plan ? `/api/v1/coach/plans/${plan.id}` : "/api/v1/coach/plans", {
          method: plan ? "PUT" : "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ clientRequestId: requestId, expectedRevision: plan?.revision ?? null, ...draft }),
        });
        onSaved(saved.id);
      }}
    />
  );
}
