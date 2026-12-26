"use client";

import { createContext, useContext, type ReactElement, type ReactNode } from "react";

/**
 * Windows are drawn at the end of the page, outside the frame that dresses the
 * old screens (`club-old`). The frame says here how it dresses, and the window
 * puts it on again. Without a frame, nothing changes.
 */
interface Look {
  scope: string;
  /** The super admin is always at night. */
  night?: boolean;
}

const PortalLookContext = createContext<Look | null>(null);

export function PortalLook({ scope, night, children }: Look & { children: ReactNode }) {
  return <PortalLookContext.Provider value={{ scope, night }}>{children}</PortalLookContext.Provider>;
}

/** Puts the look of the frame on `children`, or leaves them as they are. An element and not a component: Radix needs the div. */
export function usePortalLook(): (children: ReactElement) => ReactElement {
  const look = useContext(PortalLookContext);
  return function dress(children) {
    if (!look) return children;
    return (
      <div className={look.night ? "dark" : undefined}>
        <div className={look.scope}>
          <div className="club-old">{children}</div>
        </div>
      </div>
    );
  };
}
