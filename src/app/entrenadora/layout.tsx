import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Tu espacio de entrenadora | Zaltyko",
  robots: { index: false, follow: false },
};

export default function CoachLayout({ children }: { children: ReactNode }) {
  return children;
}
