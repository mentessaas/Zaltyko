import Link from "next/link";

import type { Leotard as LeotardLook } from "@/lib/club-ui/design";

import { Cloth, groupVars } from "../../Leotard";
import { GuideArt, type ArtId } from "./GuideArt";

export interface GuideCard {
  href: string;
  title: string;
  text?: string;
  art: ArtId;
}

/** One guide on its white piece. It carries the colours of the block it is in. */
export function GuideTile({ card, look }: { card: GuideCard; look: LeotardLook }) {
  return (
    <li className="min-w-0">
      <Link
        href={card.href}
        className="group flex h-full flex-col rounded-[20px] bg-club-paper p-2.5 text-club-paper-ink transition-transform duration-150 hover:-translate-y-1 active:scale-[0.98] motion-reduce:transform-none"
      >
        <GuideArt id={card.art} look={look} />
        <span className="block px-2 pb-2 pt-3.5">
          <span className="block text-balance text-lg font-bold leading-snug underline-offset-4 group-hover:underline">
            {card.title}
          </span>
          {card.text ? <span className="mt-1.5 block leading-snug text-[#5a5f80]">{card.text}</span> : null}
        </span>
      </Link>
    </li>
  );
}

/** A topic on its own cloth, as a group of the club with its gymnasts. */
export function TopicBlock({
  id,
  title,
  text,
  look,
  cards,
}: {
  id: string;
  title: string;
  text?: string;
  look: LeotardLook;
  cards: GuideCard[];
}) {
  return (
    <section
      aria-labelledby={id}
      style={groupVars(look)}
      className="club-edge relative isolate overflow-clip rounded-[30px] bg-group p-4 text-white [--club-focus:#fff] sm:p-7 lg:p-9"
    >
      <Cloth look={look} />
      <div className="relative grid gap-6 lg:grid-cols-[230px_minmax(0,1fr)] lg:gap-10">
        <div className="px-1 pt-1 lg:sticky lg:top-24 lg:self-start">
          <h2 id={id} className="text-balance text-[clamp(30px,3.4vw,42px)] font-bold !leading-none">
            {title}
          </h2>
          {text ? <p className="mt-3 max-w-[34ch] text-lg leading-snug">{text}</p> : null}
        </div>
        <ul className="grid gap-2.5 sm:grid-cols-2 sm:gap-3">
          {cards.map((card) => (
            <GuideTile key={card.href} card={card} look={look} />
          ))}
        </ul>
      </div>
    </section>
  );
}
