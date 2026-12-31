"use client";

import { ClubButton } from "@/components/club/controls";

/** Abre el diálogo de impresión del navegador, desde donde se guarda también como PDF. */
export function DiplomaPrintButton() {
  return <ClubButton onClick={() => window.print()}>Imprimir o guardar en PDF</ClubButton>;
}
