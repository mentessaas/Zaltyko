import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function PhoneFrame({
  children,
  tone = "night",
  className,
}: {
  children: ReactNode;
  tone?: "night" | "white";
  className?: string;
}): JSX.Element {
  return (
    <div
      className={cn(
        "web-device w-[304px] max-w-full flex-none overflow-hidden rounded-[46px] border-[10px] border-mat-night bg-chalk text-mat-night shadow-[0_50px_70px_-36px_rgba(11,20,48,0.75),0_0_0_2px_rgba(255,255,255,0.14)]",
        tone === "white" &&
          "border-white shadow-[0_50px_70px_-36px_rgba(11,20,48,0.55),0_0_0_1px_rgba(213,218,227,1)]",
        className
      )}
    >
      {children}
    </div>
  );
}

export function TabletFrame({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}): JSX.Element {
  return (
    <div
      className={cn(
        "web-device min-w-0 overflow-hidden rounded-[28px] border-[12px] border-mat-night bg-chalk text-mat-night shadow-[0_60px_80px_-44px_rgba(11,20,48,0.8),0_0_0_2px_rgba(255,255,255,0.12)]",
        className
      )}
    >
      {children}
    </div>
  );
}

export function AppHead({
  title,
  right,
  sub,
  compact,
}: {
  title: string;
  right?: ReactNode;
  sub?: ReactNode;
  compact?: boolean;
}): JSX.Element {
  return (
    <div
      className={cn(
        "web-device-head mat-field-deep px-4 pb-[14px] pt-2 text-white",
        compact && "px-[22px] py-[14px]"
      )}
    >
      <div className="flex items-end justify-between gap-2.5">
        <p className="font-display text-[1.625rem] font-black uppercase leading-[0.88] tracking-[-0.012em] [font-stretch:64%]">
          {title}
        </p>
        {right}
      </div>
      {sub && (
        <small className="mt-1.5 block text-sm leading-snug text-white/85">{sub}</small>
      )}
    </div>
  );
}

export function PhoneTabbar({
  items,
  active,
}: {
  items: readonly string[];
  active: string;
}): JSX.Element {
  return (
    <div
      aria-hidden="true"
      className="web-device-tabs grid grid-cols-4 border-t border-chalk-line bg-white px-1.5 pb-3 pt-2"
    >
      {items.map((item) => (
        <span
          key={item}
          className={cn(
            "text-center text-xs font-bold text-ramp-500 before:mx-auto before:mb-[3px] before:block before:h-[18px] before:w-[18px] before:rounded-[5px] before:border-2 before:border-current",
            item === active && "text-mat before:border-mat before:bg-mat"
          )}
        >
          {item}
        </span>
      ))}
    </div>
  );
}
