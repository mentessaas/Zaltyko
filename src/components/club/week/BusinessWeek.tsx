"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";
import type { BusinessWeekView, WeekTask } from "@/modules/business-week/domain/view";

import { ClubNotice } from "../ClubNotice";
import { ClubButton } from "../controls";
import { EmptyStage, STAGES } from "../EmptyStage";
import { Cloth, groupVars, Leotard } from "../Leotard";
import { ClubPulse } from "./ClubPulse";
import { TaskCard } from "./TaskCard";

/** What she is looking at: one thing to do, the pause after it, or the end. */
type View = { at: "task"; task: WeekTask } | { at: "pause"; put: boolean } | { at: "end" };
type Mark = { id: string; task: WeekTask; put: boolean };

const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
const COUNT = ["", "una cosa", "dos cosas", "tres cosas"];

/**
 * «Tu semana»: one single thing to do, with the message written and one button that takes her through it. Elvis saw the four areas, the
 * figures and the sources at once, and said that clubs would be overwhelmed: whatever is not the thing to do now is closed or is not here.
 */
export function BusinessWeek({ week }: { week: BusinessWeekView }) {
  const [marked, setMarked] = useState<Mark[]>([]);
  const left = week.tasks.filter(({ id }) => !marked.some(({ task }) => task.id === id));
  const [view, setView] = useState<View>(() => (week.tasks[0] ? { at: "task", task: week.tasks[0] } : { at: "end" }));
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const title = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const last = marked[marked.length - 1];

  // Another screen in the same place: whoever listens to it, or goes with the keyboard, starts from its title.
  useEffect(() => {
    if (!moved.current) return;
    title.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [view]);
  const go = (next: View) => {
    moved.current = true;
    setView(next);
  };

  if (!week.started) {
    return (
      <EmptyStage
        of="hoy"
        as="h1"
        title="Cada semana, una cosa que hacer"
        actions={
          <ClubButton asChild>
            <Link href={`/owner/athletes?${new URLSearchParams({ organizationId: week.organizationId })}`}>Añadir gimnastas</Link>
          </ClubButton>
        }
      >
        <p>Cuando el club tenga gimnastas y listas, aquí te diremos a quién llamar o qué falta, con el mensaje ya escrito.</p>
      </EmptyStage>
    );
  }

  const send = async (method: "POST" | "DELETE", body: object) => {
    setSaving(true);
    setNotice("");
    try {
      await clubRequest("/api/v1/owner/business-week/marks", { method, headers: { "content-type": "application/json" }, body: JSON.stringify({ organizationId: week.organizationId, ...body }) });
      return true;
    } catch (cause) {
      setNotice(`No se ha guardado. ${errorText(cause)}`);
      return false;
    } finally {
      setSaving(false);
    }
  };
  const mark = async (task: WeekTask, put: boolean) => {
    const id = crypto.randomUUID();
    if (!(await send("POST", { mark: id, advice: task.id, state: put ? "later" : "done", about: task.about }))) return;
    setMarked([...marked, { id, task, put }]);
    go(left.some((one) => one.id !== task.id) ? { at: "pause", put } : { at: "end" });
  };
  const undo = async () => {
    if (!last || !(await send("DELETE", { mark: last.id }))) return;
    setMarked(marked.slice(0, -1));
    go({ at: "task", task: last.task });
  };

  const task = view.at === "task" ? view.task : null;
  const next = left[0];
  const look = (task ?? (view.at === "pause" ? next : last?.task))?.look ?? STAGES.hoy.look;
  const after = task && left.includes(task) ? left.length - 1 : null;
  const head = task
    ? { title: task.title, text: task.why }
    : view.at === "pause" && next
      ? { title: `${view.put ? "De acuerdo" : "Hecho"}. ¿Tienes ${view.put ? "" : "otros "}${next.minutes} minutos?`, text: `Lo siguiente: ${lower(next.title)}.` }
      : next
        ? { title: "Por hoy, ya está", text: `${left.length === 1 ? "Queda una cosa" : `Quedan ${COUNT[left.length]}`} para esta semana. ${left.length === 1 ? "Sigue" : "Siguen"} aquí cuando quieras.` }
        : { title: marked.length || week.others.length ? "Ya está por esta semana" : "Esta semana no hace falta nada", text: `El ${week.nextMonday} te decimos qué toca.` };

  return (
    <>
      <section
        style={groupVars(look)}
        aria-labelledby="week-title"
        className="club-edge relative isolate overflow-clip rounded-[26px] bg-group p-4 pt-6 text-club-paper [--club-focus:#ffffff] sm:p-7 lg:min-h-[56vh] lg:rounded-[30px] lg:p-12"
      >
        <Cloth look={look} />
        <div className="relative grid items-center gap-x-12 lg:grid-cols-[minmax(0,700px)_minmax(0,1fr)]">
          <div className="min-w-0">
            <p className="font-semibold">{week.day.charAt(0).toUpperCase() + week.day.slice(1)}</p>
            <h1 ref={title} id="week-title" tabIndex={-1} className="mt-2.5 text-balance break-words text-[clamp(33px,5vw,56px)] font-bold !leading-[1.06] outline-none">
              {head.title}
            </h1>
            <p className="mt-3 max-w-[46ch] text-lg leading-snug lg:text-xl">{head.text}</p>
            {task ? (
              <>
                <p className="mt-2.5 text-[15px]">
                  Son {task.minutes} minutos.{after === null ? "" : after ? ` Después, ${COUNT[after]} más.` : week.tasks.length > 1 ? " Es lo último de esta semana." : " Es lo único de esta semana."}
                </p>
                <TaskCard key={task.id} task={task} saving={saving} onDone={() => void mark(task, false)} onLater={() => void mark(task, true)} onSay={setNotice} />
              </>
            ) : (
              <div className="mt-6 flex flex-wrap items-center gap-2">
                {next ? (
                  <ClubButton tone="onGroup" className="max-sm:w-full" disabled={saving} onClick={() => go({ at: "task", task: next })}>
                    {view.at === "pause" ? "Sí, la siguiente" : "Ver la siguiente"}
                  </ClubButton>
                ) : null}
                {view.at === "pause" ? (
                  <ClubButton tone="ghost" className="px-2.5 underline" disabled={saving} onClick={() => go({ at: "end" })}>
                    Por hoy vale
                  </ClubButton>
                ) : null}
                {last ? (
                  <ClubButton tone="ghost" className="px-2.5 underline" disabled={saving} onClick={() => void undo()}>
                    Deshacer lo último
                  </ClubButton>
                ) : null}
              </div>
            )}
          </div>
          <Leotard look={look} className="hidden w-full max-w-[280px] rotate-6 justify-self-center lg:block [&_.club-leotard-edge]:stroke-club-paper" />
        </div>
      </section>
      <ClubPulse
        health={week.health}
        others={week.others.filter(({ id }) => id !== task?.id && !marked.some((one) => one.task.id === id))}
        onOpen={(one) => go({ at: "task", task: one })}
      />
      <ClubNotice onClose={() => setNotice("")}>{notice}</ClubNotice>
    </>
  );
}
