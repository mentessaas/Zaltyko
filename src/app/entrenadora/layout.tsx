import type { Metadata } from "next";
import type { ReactNode } from "react";

import { isCoachAccountFlagOn } from "@/modules/coach-account/domain/coach-account";

/** Off, not even the title says that it exists. */
export function generateMetadata(): Metadata {
  return {
    ...(isCoachAccountFlagOn() ? { title: "Tu espacio de entrenadora | Zaltyko" } : {}),
    robots: { index: false, follow: false },
  };
}

export default function CoachLayout({ children }: { children: ReactNode }) {
  return children;
}
