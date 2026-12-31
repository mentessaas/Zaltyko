import type { ReactNode } from "react";

import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import { cn } from "@/lib/utils";

import { Cloth, groupVars } from "./Leotard";
import { webLook } from "./web/looks";
import { stillOf, type Who } from "./web/story/who";

/**
 * Who waits in each part of the panel while there is nothing in it: always the
 * same one, in the colour that part has in the help. Only the pairs of colour
 * and element that are in public/gimnasta.
 */
export const STAGES = {
  hoy: { clip: "pirueta", look: webLook("violeta", "wave") },
  gimnastas: { clip: "mortal", look: webLook("frambuesa", "v") },
  horario: { clip: "pirueta", look: webLook("cielo", "band") },
  cobros: { clip: "mortal", look: webLook("esmeralda", "diag") },
  club: { clip: "rueda", look: webLook("mandarina", "side") },
  familia: { clip: "rueda", look: webLook("turquesa", "wave") },
  entrenadora: { clip: "rueda", look: webLook("violeta", "wave") },
  perdida: { clip: "pirueta", look: webLook("esmeralda", "side") },
} as const satisfies Record<string, Who & { look: LeotardLook }>;

interface EmptyStageProps {
  of: keyof typeof STAGES;
  title: ReactNode;
  children?: ReactNode;
  /** What to do now. The first button is the one of the screen. */
  actions?: ReactNode;
  as?: "h1" | "h2";
  /** The page wears this cloth already, from top to bottom: a second one on it would not match. */
  onCloth?: boolean;
  className?: string;
}

/** Its own colours, the same at night: the cloth is always the light one, as on the home page. */
export const SUNNY =
  "club-sunny relative isolate overflow-clip rounded-[26px] [--club-bg:#ffffff] [--club-fill-2:#ffffff] [--club-fill:#ffffffb8] [--club-go-ink:#ffffff] [--club-go:#161a3a] [--club-ink:#161a3a] lg:rounded-[30px]";

/** The heading of a screen that has no group to take its colour from: her cloth and her gymnast, and below it the work. */
export function StageHeader({ of, title, children }: { of: keyof typeof STAGES; title: ReactNode; children?: ReactNode }) {
  const who = STAGES[of];
  return (
    <header style={groupVars(who.look)} className={SUNNY}>
      <Cloth look={who.look} />
      {/* eslint-disable-next-line @next/next/no-img-element -- six kilobytes, already in its size. */}
      <img
        src={stillOf(who)}
        alt=""
        width={656}
        height={656}
        className="pointer-events-none absolute -right-3 -top-3 h-auto w-[132px] sm:right-4 sm:top-1/2 sm:w-[230px] sm:-translate-y-1/2"
      />
      <div className="relative px-5 pb-5 pt-5 sm:flex sm:min-h-[196px] sm:flex-col sm:items-start sm:justify-center sm:py-7 sm:pl-8 sm:pr-[260px]">
        <h1 className="max-w-[calc(100%-96px)] text-balance text-[31px] font-bold !leading-[1.05] sm:max-w-none lg:text-[44px]">{title}</h1>
        {children}
      </div>
    </header>
  );
}

/** A part of the panel with nothing in it yet: the stage of the home page, not a blank page. */
export function EmptyStage({ of, title, children, actions, as: Title = "h2", onCloth = false, className }: EmptyStageProps) {
  const who = STAGES[of];
  return (
    <section
      style={groupVars(who.look)}
      className={cn(SUNNY, onCloth && "!bg-transparent", className)}
    >
      {onCloth ? null : <Cloth look={who.look} />}
      <div className="relative grid items-center gap-x-10 gap-y-4 px-6 pb-7 pt-6 sm:px-9 md:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:min-h-[min(56vh,500px)] lg:p-14">
        <div className="min-w-0">
          <Title className="max-w-[16ch] text-balance text-[clamp(32px,4.4vw,58px)] font-bold !leading-none">{title}</Title>
          {children ? <div className="mt-3.5 max-w-[42ch] text-lg leading-snug lg:text-xl">{children}</div> : null}
          {actions ? <div className="mt-6 flex flex-wrap gap-2">{actions}</div> : null}
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element -- six kilobytes, already in its size. */}
        <img
          src={stillOf(who)}
          alt=""
          width={776}
          height={656}
          className="mx-auto h-auto w-full max-w-[300px] max-md:-my-5 max-md:order-first md:max-w-[560px] md:scale-[1.12]"
        />
      </div>
    </section>
  );
}
