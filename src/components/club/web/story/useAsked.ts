"use client";

import { useEffect, useState } from "react";

/** The answer to a media query, also when it changes. No until the page is alive. */
export function useAsked(query: string) {
  const [yes, setYes] = useState(false);
  useEffect(() => {
    const asked = window.matchMedia(query);
    const answer = () => setYes(asked.matches);
    answer();
    asked.addEventListener("change", answer);
    return () => asked.removeEventListener("change", answer);
  }, [query]);
  return yes;
}
