"use client";

import { useMemo, useState } from "react";

import { exerciseLabel, exercisesIn } from "@/modules/class-builder/domain/build-class";

import { ClubDialog } from "../ClubDialog";
import { ClubButton } from "../controls";
import { ExerciseCard } from "./ExerciseCard";

/** Of what a part says to do, how each exercise of the library is done. Nothing when it names none. */
export function PartExercises({ content }: { content: string }) {
  const exercises = useMemo(() => exercisesIn(content), [content]);
  const [open, setOpen] = useState(false);
  if (!exercises.length) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-1.5 inline-flex min-h-11 items-center font-semibold underline underline-offset-4 print:hidden"
      >
        Cómo se hace
      </button>
      <ClubDialog open={open} label="Cómo se hace" onClose={() => setOpen(false)} className="w-[min(680px,calc(100%-24px))]">
        <div className="grid gap-6 p-5 sm:p-6">
          {/* First, and not last: the dialog opens on the first thing that can be pressed, and that has to be its top. */}
          <ClubButton tone="soft" className="justify-self-end" onClick={() => setOpen(false)}>
            Cerrar
          </ClubButton>
          {exercises.map((one) => (
            <section key={one.id} className="grid gap-2">
              <h2 className="text-2xl font-bold">{exerciseLabel(one)}</h2>
              <ExerciseCard exercise={one} />
            </section>
          ))}
        </div>
      </ClubDialog>
    </>
  );
}
