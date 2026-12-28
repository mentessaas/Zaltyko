"use client";

import Link from "next/link";
import { useRef, useState } from "react";

import { cn } from "@/lib/utils";
import type { WeekTask } from "@/modules/business-week/domain/view";

import { ClubIcon } from "../ClubIcon";
import { ClubButton } from "../controls";
import { whatsappHref } from "../gymnasts/facts";
import { Leotard } from "../Leotard";

/** So many names at once; the rest, when she asks for them. */
const AT_ONCE = 4;
const KIND = { estudio: "Lo dice un estudio", ley: "Es la norma", dato: "Es un dato de fuera", nuestro: "Es idea nuestra" } as const;
const PEOPLE: Record<string, string> = { fuga: "Quiénes se han ido" };

interface TaskCardProps {
  task: WeekTask;
  saving: boolean;
  onDone: () => void;
  onLater: () => void;
  onSay: (text: string) => void;
}

/** One thing to do: to whom, the message, and one button that takes her from one to the next until it is done. */
export function TaskCard({ task, saving, onDone, onLater, onSay }: TaskCardProps) {
  const { people, message, open } = task;
  const [person, setPerson] = useState(0);
  const [all, setAll] = useState(false);
  const [copied, setCopied] = useState<ReadonlySet<number>>(new Set());
  const note = useRef<HTMLParagraphElement>(null);
  const writes = people.some(({ text }) => text);
  const who = writes ? people[person]! : null;
  const text = who?.text ?? message?.text;
  const whatsapp = who?.phone && text ? whatsappHref(who.phone, text) : null;
  const from = all ? 0 : Math.floor(person / AT_ONCE) * AT_ONCE;
  const names = all ? people : people.slice(from, from + AT_ONCE);
  /** Two adults with the same name are told apart by their gymnast. */
  const nameOf = (one: WeekTask["people"][number]) => (people.filter(({ name }) => name === one.name).length > 1 ? `${one.name}, por ${one.line.split(/[,.]/)[0]}` : one.name);
  const next = writes ? people.findIndex((_, n) => !copied.has(n)) : copied.has(0) ? -1 : 0;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text!);
      setCopied(new Set([...copied, person]));
      onSay("Copiado. Cámbialo a tu manera antes de mandarlo.");
    } catch {
      const range = document.createRange();
      range.selectNodeContents(note.current!);
      window.getSelection()?.removeAllRanges();
      window.getSelection()?.addRange(range);
      onSay("No se ha podido copiar. Está marcado: cópialo tú.");
    }
  };

  /** What the one button does now. It is always the same one, so that the focus stays where it is. */
  const step = open?.main ? "open" : text && !copied.has(person) ? "copy" : text && next >= 0 ? "next" : "done";
  const steps = (
    <ol className="grid gap-3">
      {task.steps.map((one, n) => (
        <li key={one} className="grid grid-cols-[32px_minmax(0,1fr)] gap-3">
          <span aria-hidden="true" className="club-edge relative grid h-8 w-8 place-items-center rounded-full bg-group font-bold text-club-paper">
            {n + 1}
          </span>
          <span className="pt-0.5">{one}</span>
        </li>
      ))}
    </ol>
  );
  const list = (
    <ul className="grid gap-3">
      {people.map((one) => (
        <li key={one.id} className="flex items-center gap-3">
          {one.look ? <Leotard look={one.look} className="w-8" /> : null}
          <span className="min-w-0">
            <b className="block font-semibold">{one.name}</b>
            <span className="text-[15px] text-club-soft">{one.line}</span>
          </span>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="mt-6 grid gap-4 rounded-[22px] bg-club-bg p-[18px] text-club-ink [--club-focus:var(--club-go)] sm:p-6">
      {writes && people.length > 1 ? (
        <div role="group" aria-label="A quién" className="flex flex-wrap gap-2">
          {names.map((one, k) => (
            <button
              key={one.id}
              type="button"
              aria-pressed={from + k === person}
              onClick={() => setPerson(from + k)}
              className={cn("min-h-11 rounded-[13px] px-4 py-1.5 text-left font-semibold", from + k === person ? "bg-club-ink text-club-bg" : "bg-club-fill hover:bg-club-fill-2")}
            >
              {nameOf(one)}
              {copied.has(from + k) ? <span className="after:content-['_✓']"><span className="sr-only">, copiado</span></span> : null}
            </button>
          ))}
          {!all && people.length > AT_ONCE ? (
            <button type="button" onClick={() => setAll(true)} className="min-h-11 px-2 font-semibold underline underline-offset-4">
              Ver las {people.length}
            </button>
          ) : null}
        </div>
      ) : null}
      {who ? <p className="text-club-soft">{who.line}</p> : message ? <p className="text-club-soft">Para {message.to.charAt(0).toLowerCase() + message.to.slice(1)}</p> : null}
      {text ? (
        <p ref={note} data-testid="message" className="whitespace-pre-line break-words rounded-[20px] rounded-bl-md bg-club-fill px-5 py-4 text-[17px]">
          {text}
        </p>
      ) : (
        steps
      )}
      {task.mind ? <p className="font-semibold">{task.mind}</p> : null}
      {who?.phone || who?.email ? (
        <p className="flex flex-wrap gap-x-5">
        {whatsapp ? (
          <a href={whatsapp} target="_blank" rel="noopener noreferrer" onClick={() => setCopied(new Set([...copied, person]))} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">
            Abrirlo en WhatsApp
          </a>
        ) : null}
        <a href={who.phone ? `tel:${who.phone.replace(/[^\d+]/g, "")}` : `mailto:${who.email}`} className="inline-flex min-h-11 w-fit max-w-full items-center break-all font-semibold underline underline-offset-4">
          {who.phone ? `Llamar al ${who.phone}` : `Escribir a ${who.email}`}
        </a>
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        {step === "open" ? (
          <ClubButton asChild className="max-sm:w-full">
            <Link href={open!.href}>{open!.label}</Link>
          </ClubButton>
        ) : (
          <ClubButton className="max-sm:w-full" disabled={saving} onClick={() => (step === "copy" ? void copy() : step === "next" ? setPerson(next) : onDone())}>
            {step === "copy" ? "Copiar el mensaje" : step === "next" ? `Siguiente: ${nameOf(people[next]!)}` : "Hecho"}
          </ClubButton>
        )}
        {step === "done" ? null : (
          <ClubButton tone="ghost" className="px-2 underline" disabled={saving} onClick={onDone}>
            Ya está hecho
          </ClubButton>
        )}
        <ClubButton tone="ghost" className="px-2 underline" disabled={saving} onClick={onLater}>
          Esta semana no
        </ClubButton>
      </div>
      {!writes && people.length ? <Fold title={PEOPLE[task.id] ?? "Quiénes son"}>{list}</Fold> : null}
      <Fold title={text ? "Cómo hacerlo y por qué" : "Por qué lo decimos"}>
        {text ? steps : null}
        {open && !open.main ? (
          <Link href={open.href} className="inline-flex min-h-11 w-fit items-center font-semibold underline underline-offset-4">
            {open.label}
          </Link>
        ) : null}
        {task.stake ? <p>{task.stake}</p> : null}
        <ul className="grid gap-3 text-[15px]">
          {task.sources.map((source) => (
            <li key={source.text}>
              <b className="block font-semibold">{KIND[source.kind]}</b>
              <span className="text-club-soft">
                {source.text}
                {source.url ? (
                  <>
                    {" "}
                    <a href={source.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
                      Verlo
                    </a>
                  </>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      </Fold>
    </div>
  );
}

function Fold({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group border-t border-club-line pt-1.5">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 font-semibold [&::-webkit-details-marker]:hidden">
        {title}
        <ClubIcon name="siguiente" className="group-open:rotate-180" />
      </summary>
      <div className="grid gap-4 pb-1 pt-3">{children}</div>
    </details>
  );
}
