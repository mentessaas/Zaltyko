import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ClubRoot } from "@/components/club/ClubRoot";

import { ClubShowcase } from "./ClubShowcase";

export const metadata: Metadata = {
  title: "Piezas de la interfaz nueva",
  robots: { index: false, follow: false, nocache: true },
};

/** Development tool, like /dev/theme-preview: 404 on every deployment. */
export default function ClubShowcasePage() {
  if (process.env.NODE_ENV !== "development" || process.env.VERCEL_ENV) notFound();
  return (
    <ClubRoot>
      <ClubShowcase />
    </ClubRoot>
  );
}
