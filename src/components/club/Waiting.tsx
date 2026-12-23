"use client";

import { useLinkStatus } from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Inside a link: it dims while its page is on the way, so the tap is seen to have worked. */
export function Waiting({ children }: { children: ReactNode }) {
  const { pending } = useLinkStatus();
  return (
    <span className={cn("grid justify-items-center gap-px transition-opacity duration-200", pending && "opacity-50")}>
      {children}
    </span>
  );
}
