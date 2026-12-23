"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";

import type { NextStep as Step } from "@/modules/owner-dashboard/application/club-next-step";

import { ClubIcon, type IconName } from "../ClubIcon";
import { ClubButton } from "../controls";

const STEPS: Record<Step, { icon: IconName; title: string; why: string; action: string }> = {
  equipo: {
    icon: "cuenta",
    title: "Invita a tu entrenadora",
    why: "Pasará lista desde su móvil y tú verás quién ha venido.",
    action: "Invitarla",
  },
  cuotas: {
    icon: "cobros",
    title: "Pon lo que paga cada grupo",
    why: "Así cada mes las cuotas salen solas con su importe. No se cobra nada hasta que tú lo digas.",
    action: "Poner las cuotas",
  },
  familias: {
    icon: "gimnastas",
    title: "Invita a las familias",
    why: "Verán el horario, la asistencia y las cuotas de su gimnasta desde el móvil.",
    action: "Invitarlas",
  },
};
/** "Ahora no" lasts this long. */
const AGAIN = 30 * 86_400_000;

type Later = Partial<Record<Step, string>>;

function readLater(key: string): Later {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(key) ?? "{}");
    return saved && typeof saved === "object" ? (saved as Later) : {};
  } catch {
    return {};
  }
}

/** One thing the club could do next, never a list of them. "Ahora no" is a complete answer. */
export function NextStep({
  organizationId,
  steps,
  hrefs,
  children,
}: {
  organizationId: string;
  steps: readonly Step[];
  hrefs?: Record<Step, string>;
  /** What goes in its place when there is nothing to offer. */
  children?: ReactNode;
}) {
  const key = `zaltyko:next-step:${organizationId}`;
  const [later, setLater] = useState<Later | null>(null);
  const [said, setSaid] = useState(false);
  const answer = useRef<HTMLParagraphElement>(null);
  // What she put off is on this device: it is only known in the browser.
  useEffect(() => setLater(readLater(key)), [key]);

  // The next one waits for another visit: saying no must not bring a new question.
  if (said) {
    return (
      <p ref={answer} role="status" tabIndex={-1} className="mt-9 text-club-soft outline-none">
        De acuerdo. Te lo recordaremos dentro de un mes.
      </p>
    );
  }
  if (!later) return null;
  const step = steps.find((id) => !(Date.now() - Date.parse(later[id] ?? "") < AGAIN));
  if (!step || !hrefs) return <>{children}</>;
  const { icon, title, why, action } = STEPS[step];
  return (
    <section aria-labelledby="club-next-step" className="mt-9 rounded-[22px] bg-club-fill p-5 lg:px-7">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3.5">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-club-bg">
          <ClubIcon name={icon} />
        </span>
        <div className="min-w-[210px] flex-1">
          <h2 id="club-next-step" className="text-xl font-bold">
            {title}
          </h2>
          <p className="mt-0.5 text-club-soft">{why}</p>
        </div>
        <p className="flex flex-wrap gap-1.5">
          <ClubButton asChild className="bg-club-ink text-club-bg">
            <Link href={hrefs[step]}>{action}</Link>
          </ClubButton>
          <ClubButton
            tone="ghost"
            onClick={() => {
              try {
                window.localStorage.setItem(key, JSON.stringify({ ...later, [step]: new Date().toISOString() }));
              } catch {
                // Without storage it is only put off for this visit.
              }
              setSaid(true);
              requestAnimationFrame(() => answer.current?.focus({ preventScroll: true }));
            }}
          >
            Ahora no
          </ClubButton>
        </p>
      </div>
    </section>
  );
}
