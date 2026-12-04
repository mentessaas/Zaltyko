import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Tape({ children }: { children: ReactNode }): JSX.Element {
  return <span className="tape-strip">{children}</span>;
}
export function TapeBlue({ children }: { children: ReactNode }): JSX.Element {
  return <span className="tape-strip tape-strip-blue">{children}</span>;
}

export function LandingStatement({
  id,
  tone,
  ghost,
  title,
  body,
  piece,
  flip = false,
  children,
}: {
  id: string;
  tone: "chalk" | "white" | "mat";
  ghost?: string;
  title: ReactNode;
  body: string;
  piece?: ReactNode;
  flip?: boolean;
  children?: ReactNode;
}): JSX.Element {
  return (
    <section
      aria-labelledby={id}
      className={cn(
        "relative overflow-hidden border-b border-chalk-line",
        tone === "chalk" && "chalk-field",
        tone === "white" && "bg-white",
        tone === "mat" && "mat-field"
      )}
    >
      {ghost ? (
        <p
          aria-hidden="true"
          className={cn(
            "ghost-time top-1/2 -translate-y-1/2 text-[clamp(9rem,27vw,25rem)]",
            tone === "mat" && "ghost-time-night",
            flip ? "left-[-1.5vw]" : "right-[-1.5vw]"
          )}
        >
          {ghost}
        </p>
      ) : null}
      <div className="relative z-[1] mx-auto grid min-w-0 max-w-[1280px] items-center gap-[clamp(32px,6vw,96px)] px-[clamp(20px,4vw,56px)] py-[clamp(56px,6.2vw,90px)] lg:grid-cols-2">
        <div
          className={cn(
            "min-w-0",
            flip && piece && "lg:order-2",
            !piece && "lg:col-span-2"
          )}
        >
          <h2
            id={id}
            className="font-display text-[clamp(2.5rem,5.4vw,5rem)] font-black uppercase leading-[0.88] tracking-[-0.012em] [font-stretch:64%] [text-wrap:balance]"
          >
            {title}
          </h2>
          <p
            className={cn(
              "mt-[26px] max-w-[30rem] text-[1.1875rem] leading-relaxed",
              tone === "mat" ? "text-white/90" : "text-ramp-600"
            )}
          >
            {body}
          </p>
          {children ? <div className="mt-10">{children}</div> : null}
        </div>
        {piece ? (
          <div
            className={cn(
              "flex min-w-0 items-center justify-center",
              flip && "lg:order-1"
            )}
          >
            {piece}
          </div>
        ) : null}
      </div>
    </section>
  );
}
