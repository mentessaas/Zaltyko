"use client";

import { useSearchParams } from "next/navigation";
import { useCallback } from "react";

/**
 * What is open and filtered lives in the address: it can be shared, reloaded,
 * and the phone's back button closes a record instead of leaving the screen.
 * Next keeps `useSearchParams` in step with `window.history`, so nothing is
 * asked to the server for a change of filter.
 */
export function useAddress() {
  const params = useSearchParams();
  const change = useCallback((values: Record<string, string | null>, options: { back?: boolean } = {}) => {
    const url = new URL(window.location.href);
    for (const [name, value] of Object.entries(values)) {
      if (value) url.searchParams.set(name, value);
      else url.searchParams.delete(name);
    }
    if (url.href !== window.location.href) window.history[options.back ? "pushState" : "replaceState"](null, "", url);
  }, []);
  return [params, change] as const;
}
