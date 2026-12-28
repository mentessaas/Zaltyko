"use client";

import Link from "next/link";
import { useRef, useState } from "react";

import { errorText } from "@/lib/club-ui/request";
import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import type { JoinedWithout as Joined, JoinQuestion } from "@/modules/extra-charges/domain/extra-charge";

import { ClubDialog } from "../ClubDialog";
import { ClubButton } from "../controls";
import { readJoinQuestion } from "../gymnasts/join-question";
import { JoinEnrolment } from "../gymnasts/JoinEnrolment";
import { Leotard } from "../Leotard";

/** More than these are not a reminder but a list, and there is a screen for that. */
const SHOWN = 4;

/** Who came in after the enrolment was charged and does not have it. It goes away by itself after a month. */
export function JoinedWithout({
  organizationId,
  locationId,
  girls,
  groups,
  allHref,
  hidden,
  onChanged,
}: {
  organizationId: string;
  locationId: string | null;
  girls: Joined[];
  groups: Array<{ groupId: string; name: string; look: LeotardLook }>;
  /** «Cobrar otra cosa», with the enrolment chosen. */
  allHref: string;
  /** She is looking at something else. */
  hidden: boolean;
  onChanged: () => void;
}) {
  const [asked, setAsked] = useState<{ girl: Joined; question: JoinQuestion } | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [error, setError] = useState("");
  const answered = useRef(false);

  async function open(girl: Joined) {
    if (opening) return;
    setOpening(girl.athleteId);
    setError("");
    try {
      const question = await readJoinQuestion({ organizationId, locationId, athleteId: girl.athleteId });
      answered.current = false;
      if (question) setAsked({ girl, question });
      // Somebody else has done it meanwhile.
      else onChanged();
    } catch (cause) {
      setError(errorText(cause));
    }
    setOpening(null);
  }
  const close = () => {
    setAsked(null);
    if (answered.current) onChanged();
  };

  // The window stays when the page is read again and she is no longer on the list: it still asks if it was paid.
  return (
    <>
      {girls.length && !hidden ? list() : null}
      <ClubDialog open={asked !== null} onClose={close} keep label="La matrícula" className="m-auto max-h-[calc(100dvh-24px)]">
        {asked ? (
          <JoinEnrolment
            organizationId={organizationId}
            locationId={locationId}
            girl={asked.girl}
            question={asked.question}
            onAnswered={() => {
              answered.current = true;
            }}
            onClose={close}
          />
        ) : null}
      </ClubDialog>
    </>
  );

  function list() {
    return (
    <section aria-labelledby="joined-without" className="mb-5 max-w-[760px]">
      <h2 id="joined-without" className="text-[24px] font-bold">
        {girls.length === 1 ? "Ha entrado sin matrícula" : "Han entrado sin matrícula"}
      </h2>
      <ul className="mt-1">
        {girls.slice(0, SHOWN).map((girl) => {
          const group = groups.find(({ groupId }) => girl.groupIds.includes(groupId));
          return (
            <li key={girl.athleteId} className="flex items-center gap-3.5 border-t border-club-line py-2.5 first:border-0">
              {group ? <Leotard look={group.look} name={girl.name} className="w-9 shrink-0" /> : null}
              <p className="min-w-0 flex-1">
                <b className="block break-words font-semibold leading-snug">{girl.name}</b>
                {group ? <span className="block text-[15px] text-club-soft">{group.name}</span> : null}
              </p>
              <ClubButton tone="soft" aria-disabled={opening !== null} aria-label={`Cobrar la matrícula de ${girl.name}`} onClick={() => void open(girl)}>
                {opening === girl.athleteId ? "Abriendo…" : "Cobrarla"}
              </ClubButton>
            </li>
          );
        })}
      </ul>
      {error ? (
        <p role="alert" className="mt-1 font-semibold text-club-due">
          {error}
        </p>
      ) : null}
      {girls.length > SHOWN ? (
        <Link href={allHref} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">
          Ver las {girls.length}
        </Link>
      ) : (
        <p className="text-[15px] text-club-soft">{girls.length === 1 ? "Sale" : "Salen"} aquí el primer mes.</p>
      )}
    </section>
    );
  }
}
