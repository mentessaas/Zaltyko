"use client";

import { createContext, useContext, type ReactNode } from "react";

const NewUi = createContext(false);

/**
 * Carries the switch to the shells that are drawn in the browser. The root
 * layout reads it in the server (`isNewUiEnabled`); a page should ask there.
 */
export function NewUiProvider({ on, children }: { on: boolean; children: ReactNode }) {
  return <NewUi.Provider value={on}>{children}</NewUi.Provider>;
}

export const useNewUi = () => useContext(NewUi);
