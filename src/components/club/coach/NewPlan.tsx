"use client";

import { useRouter } from "next/navigation";

import { COACH_HOME } from "@/modules/coach-account/domain/coach-account";

import { PlanEditor, type PlanEditorProps } from "./PlanEditor";

export function NewPlan(props: Omit<PlanEditorProps, "plan" | "onSaved" | "onCancel">) {
  const router = useRouter();
  return (
    <PlanEditor
      {...props}
      plan={null}
      onSaved={(id) => router.replace(`${COACH_HOME}/planes/${id}`)}
      onCancel={() => router.push(COACH_HOME)}
    />
  );
}
