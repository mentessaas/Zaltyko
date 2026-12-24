"use client";

import { useEffect, useRef } from "react";

/** What just happened, read aloud and brought into sight if she is covering it. */
export function Said({ children }: { children: string }) {
  const line = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (children) line.current?.scrollIntoView({ block: "nearest" });
  }, [children]);
  return (
    <p ref={line} role="status" className="font-semibold empty:sr-only">
      {children}
    </p>
  );
}
