"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";
import { cn } from "@/lib/utils";
import { COACH_HOME, planMinutes, type CoachPlan } from "@/modules/coach-account/domain/coach-account";

import { ClubDialog } from "../ClubDialog";
import { ClubButton } from "../controls";
import { Cloth, groupVars } from "../Leotard";
import { PlanEditor, type PlanEditorProps } from "./PlanEditor";
import { apparatusWord, kindWord, planLook, planSize } from "./words";

/** A plan to read in the gym, on the phone or on paper. */
export function PlanSheet({
  plan,
  ...editor
}: { plan: CoachPlan } & Omit<PlanEditorProps, "plan" | "onSaved" | "onCancel">) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const look = planLook(plan.blocks.flatMap(({ apparatus }) => (apparatus ? [apparatus] : [])));

  if (editing) {
    return (
      <PlanEditor
        {...editor}
        plan={plan}
        onCancel={() => setEditing(false)}
        onSaved={() => {
          setEditing(false);
          router.refresh();
        }}
      />
    );
  }

  const remove = async () => {
    setBusy(true);
    setError("");
    try {
      await clubRequest(`/api/v1/coach/plans/${plan.id}`, { method: "DELETE" });
      router.replace(COACH_HOME);
      router.refresh();
    } catch (cause) {
      setError(errorText(cause));
      setBusy(false);
    }
  };

  return (
    <article>
      <header
        style={groupVars(look)}
        className="club-edge relative isolate overflow-clip rounded-[26px] bg-group p-5 text-club-paper lg:rounded-[30px] lg:p-10 print:rounded-none print:bg-transparent print:p-0 print:text-black"
      >
        <span className="absolute inset-0 -z-10 print:hidden">
          <Cloth look={look} />
        </span>
        <h1 className="relative break-words text-[clamp(34px,5vw,60px)] font-bold leading-none">{plan.title}</h1>
        {plan.focus ? <p className="relative mt-3 text-xl leading-snug">{plan.focus}</p> : null}
        <p className="relative mt-3 font-semibold">{planSize(plan.blocks.length, planMinutes(plan.blocks))}</p>
      </header>

      <div className="mt-3 flex flex-wrap gap-2 print:hidden">
        <ClubButton onClick={() => setEditing(true)}>Cambiarlo</ClubButton>
        <ClubButton tone="soft" onClick={() => window.print()}>
          Imprimir
        </ClubButton>
        <ClubButton tone="ghost" onClick={() => setLeaving(true)}>
          Borrar
        </ClubButton>
      </div>

      <ol className="mt-5 grid gap-3 lg:mt-7 print:gap-0">
        {plan.blocks.map((block, index) => {
          const dress = block.apparatus ? planLook([block.apparatus]) : null;
          return (
            <li
              key={index}
              style={dress ? groupVars(dress) : undefined}
              className={cn(
                "relative isolate grid grid-cols-[64px_minmax(0,1fr)] items-start gap-4 overflow-clip rounded-[22px] p-4 sm:p-5 lg:grid-cols-[96px_minmax(0,1fr)] print:break-inside-avoid print:rounded-none print:border-t print:border-black/30 print:bg-transparent print:px-0 print:text-black",
                dress ? "club-edge bg-group text-club-paper" : "bg-club-fill"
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
                <h2 className="text-[17px] font-semibold [font-family:inherit]">
                  {kindWord(block.kind)}
                  {block.apparatus ? `, ${apparatusWord(block.apparatus).toLowerCase()}` : ""}
                </h2>
                <p className="mt-1 whitespace-pre-line break-words text-xl leading-snug">{block.content}</p>
                {block.catalogLink ? (
                  <p className="mt-1.5">
                    De la biblioteca: {block.catalogLink.name}
                    {block.catalogLink.status === "withdrawn" ? " (ya no está)" : ""}
                  </p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
      {plan.note ? (
        <section className="mt-7">
          <h2 className="text-2xl font-bold">Notas</h2>
          <p className="mt-2 max-w-[56ch] whitespace-pre-line break-words text-lg">{plan.note}</p>
        </section>
      ) : null}
      <p className="mt-9 print:hidden">
        <Link
          href={COACH_HOME}
          className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
        >
          Volver a tus planes
        </Link>
      </p>

      <ClubDialog open={leaving} label="Borrar el plan" onClose={() => (busy ? undefined : setLeaving(false))}>
        <div className="grid gap-4 p-5 sm:p-6">
          <h2 className="text-2xl font-bold">¿Borrar «{plan.title}»?</h2>
          <p>Se borra para siempre.</p>
          <p role="alert" className="font-semibold text-club-due empty:hidden">
            {error}
          </p>
          <div className="flex flex-wrap gap-2">
            <ClubButton onClick={remove} disabled={busy}>
              {busy ? "Borrando…" : "Sí, borrarlo"}
            </ClubButton>
            <ClubButton tone="soft" onClick={() => setLeaving(false)} disabled={busy}>
              Dejarlo
            </ClubButton>
          </div>
        </div>
      </ClubDialog>
    </article>
  );
}
