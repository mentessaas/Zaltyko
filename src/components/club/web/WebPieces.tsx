import Link from "next/link";
import type { ReactNode } from "react";

import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import { cn } from "@/lib/utils";

import { ClubIcon } from "../ClubIcon";
import { ClubButton } from "../controls";
import { Cloth, groupVars } from "../Leotard";
import { pageClip } from "./looks";
import type { ClipName } from "./story/gymnast-types";
import { Performer } from "./story/Performer";
import { stillOf, turnOf } from "./story/who";
import { TryList } from "./TryList";
import { webWidth } from "./WebFrame";

interface WebHeroProps {
  id: string;
  look: LeotardLook;
  title: ReactNode;
  lede?: ReactNode;
  meta?: ReactNode;
  back?: { href: string; label: string };
  /** A legal text: smaller, and nothing beside it. */
  quiet?: boolean;
  /** A guide: its title is long, so it is smaller, and she is beside it. */
  size?: "page" | "guide";
  /** Another element than the one of its colour. In rhythmic she only does the wheel. */
  clip?: ClipName;
  /** Instead of her. */
  beside?: ReactNode;
  /** On a phone, what the page is for comes before her. */
  straight?: boolean;
  children?: ReactNode;
}

const ACTIONS: Record<ClipName, string> = { pirueta: "Ver la pirueta", rueda: "Ver la rueda", mortal: "Ver el mortal" };

/** How a page begins: its own cloth, in the light colour, with the words in ink. */
export function WebHero({
  id,
  look,
  title,
  lede,
  meta,
  back,
  quiet = false,
  size = "page",
  clip = pageClip(look),
  beside,
  straight = false,
  children,
}: WebHeroProps) {
  const small = quiet || size === "guide";
  return (
    <section aria-labelledby={id} style={groupVars(look)} className="club-web-hero club-sunny relative isolate overflow-clip">
      <Cloth look={look} />
      <div
        className={cn(
          webWidth,
          "relative grid items-center gap-x-14 gap-y-9 pb-12 pt-24 sm:pt-28 lg:pb-16",
          quiet ? "lg:pb-12" : "lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]"
        )}
      >
        <div className="min-w-0">
          {back ? (
            <Link
              href={back.href}
              className="-ml-1 mb-3 inline-flex min-h-11 items-center gap-1 font-semibold underline-offset-4 hover:underline"
            >
              <ClubIcon name="siguiente" className="rotate-90" />
              {back.label}
            </Link>
          ) : null}
          <h1
            id={id}
            className={cn(
              "max-w-[18ch] text-balance font-bold",
              small ? "max-w-[26ch] text-[clamp(34px,4.6vw,58px)] !leading-[1.02]" : "text-[clamp(40px,6vw,76px)] !leading-[0.98]"
            )}
          >
            {title}
          </h1>
          {meta ? <p className="mt-3 font-semibold">{meta}</p> : null}
          {lede ? <div className="mt-5 max-w-[46ch] text-xl leading-snug">{lede}</div> : null}
          {children ? <div className="mt-7">{children}</div> : null}
        </div>
        {quiet ? null : beside ? (
          beside
        ) : (
          <Performer
            turn={turnOf({ clip, look })}
            withScroll
            action={ACTIONS[clip]}
            className={cn(
              "mx-auto w-full max-w-[320px] lg:mx-0",
              size === "guide" ? "max-w-[250px] lg:max-w-[420px] lg:justify-self-center" : "lg:max-w-none",
              straight && "max-lg:hidden"
            )}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- six kilobytes, already in its size. */}
            <img src={stillOf({ clip, look })} alt="" width={776} height={656} className="h-full w-full" />
          </Performer>
        )}
      </div>
    </section>
  );
}

const REGISTER = "/auth/register?role=owner";

/** What to do next, at the end of every page. */
export function WebClose({
  id,
  title,
  text,
  actions,
  note,
}: {
  id: string;
  title: ReactNode;
  text?: ReactNode;
  actions: ReactNode;
  note?: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={cn(webWidth, "pb-16 pt-6 lg:pb-24")}>
      <div className="club-web-close grid gap-6 rounded-[30px] bg-club-fill p-6 sm:p-10 lg:grid-cols-[minmax(0,1.2fr)_auto] lg:items-center lg:gap-12 lg:p-14">
        <div className="min-w-0">
          <h2 id={id} className="text-balance text-[clamp(30px,4vw,48px)] font-bold">
            {title}
          </h2>
          {text ? <p className="mt-3 max-w-[52ch] text-lg text-club-soft">{text}</p> : null}
        </div>
        <div className="grid justify-items-start gap-2.5">
          <div className="flex flex-wrap gap-2">{actions}</div>
          {note ? <p className="text-[15px] text-club-soft">{note}</p> : null}
        </div>
      </div>
    </section>
  );
}

/** The one thing to do: a club of their own. */
export function StartButton({ origin, onSunny = false }: { origin?: string; onSunny?: boolean }) {
  return (
    <ClubButton asChild className={cn("min-h-14 px-6 text-lg", onSunny && "bg-[#161a3a] text-white")}>
      <Link href={origin ? `${REGISTER}&origen=${origin}` : REGISTER}>Crear mi club gratis</Link>
    </ClubButton>
  );
}

/** Open from the start, as the structured data says the same. */
export function WebFaqList({
  idPrefix,
  items,
  className,
  firstOnly = false,
}: {
  idPrefix: string;
  items: readonly { question: string; answer: string }[];
  className?: string;
  /** On the home page only the first is open: the page is short. */
  firstOnly?: boolean;
}) {
  return (
    <div className={className}>
      {items.map(({ question, answer }, index) => (
        <details
          key={question}
          id={`${idPrefix}-${index}`}
          open={!firstOnly || index === 0}
          className="group border-t border-club-line last:border-b"
        >
          <summary className="flex min-h-[60px] cursor-pointer list-none items-center justify-between gap-4 py-3 text-lg font-semibold [&::-webkit-details-marker]:hidden">
            {question}
            <ClubIcon name="siguiente" className="shrink-0 transition-transform duration-150 group-open:rotate-180" />
          </summary>
          <p className="max-w-[68ch] pb-5 text-club-soft">{answer}</p>
        </details>
      ))}
    </div>
  );
}

/** The list to try, as a band of any page. */
export function TryListBand() {
  return (
    <section aria-labelledby="try-list" className={cn(webWidth, "py-12 lg:py-20")}>
      <h2 id="try-list" className="text-balance text-[clamp(32px,4.2vw,52px)] font-bold">
        Pasa lista aquí mismo
      </h2>
      <p className="mt-3 text-xl text-club-soft">Toca a quien falte y guarda. No hace falta registrarse.</p>
      <div className="mt-7">
        <TryList />
      </div>
    </section>
  );
}
