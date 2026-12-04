"use client";

import { useEffect, useState } from "react";

type ClockState = { label: string; time: string };
const INITIAL_CLOCK: ClockState = { label: "HOY", time: "17:30" };

function formatMinutes(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(Math.round(minutes) % 60).padStart(2, "0")}`;
}

export function StoryClock(): JSX.Element {
  const [clock, setClock] = useState(INITIAL_CLOCK);

  useEffect(() => {
    const anchors = Array.from(
      document.querySelectorAll<HTMLElement>("[data-story-time]")
    ).map((element) => {
      const [hour, minute] = (element.dataset.storyTime ?? "17:30")
        .split(":")
        .map(Number);
      return {
        element,
        minutes: hour * 60 + minute,
        label: element.dataset.storyLabel ?? "HOY",
        flow: element.hasAttribute("data-story-flow"),
      };
    });
    if (!anchors.length) return;
    let ticking = false;
    const update = () => {
      ticking = false;
      const middle = window.scrollY + window.innerHeight * 0.45;
      let index = 0;
      anchors.forEach((anchor, position) => {
        if (anchor.element.offsetTop <= middle) index = position;
      });
      const current = anchors[index];
      const next = anchors[index + 1];
      let minutes = current.minutes;
      let label = current.label;
      if (current.flow && next) {
        const progress = Math.min(
          1,
          Math.max(
            0,
            (middle - current.element.offsetTop) /
              (next.element.offsetTop - current.element.offsetTop)
          )
        );
        minutes = Math.floor(
          current.minutes + (next.minutes - current.minutes) * progress
        );
        if (minutes >= 21 * 60) label = "ESTA NOCHE";
      }
      setClock({ label, time: formatMinutes(minutes) });
    };
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", update);
    update();
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", update);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="hidden items-center gap-2.5 rounded-sm bg-mat-night px-3 py-1.5 sm:flex"
    >
      <span className="floor-label hidden min-w-[5.6em] text-right text-mat-lane lg:inline">
        {clock.label}
      </span>
      <b className="font-display text-[1.625rem] font-black leading-none tabular text-white [font-stretch:64%]">
        {clock.time}
      </b>
    </div>
  );
}
