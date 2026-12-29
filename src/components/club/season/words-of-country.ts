"use client";

import { createContext, useContext } from "react";

import type { App } from "@/modules/group-season/domain/macro/programme";
import { appWord } from "@/modules/group-season/domain/macro/words";

/** Where the club is: the apparatus are called there as its federation writes them. */
export const SeasonCountry = createContext<string | null>(null);
export function useAppWord(): (app: App) => string {
  const country = useContext(SeasonCountry);
  return (app) => appWord(app, country);
}
