import { EVENT_LINK_PATH } from "@/modules/club-events/domain/club-event-link";

/**
 * The secret of the link of an event between clubs (ADR-0038): `/evento#<43 letters>`. Like the ones of the invitations it is taken out of
 * the address before anything else reads it. Unlike them it survives signing in, in this tab only: it opens a poster, not an account.
 */
const KEPT = "zaltyko:event-link";
let pending: string | null = null;

/** Called by the browser instrumentation before any SDK starts, and by the page. */
export function captureEventLinkFragment(): boolean {
  if (typeof window === "undefined" || window.location.pathname !== EVENT_LINK_PATH) {
    pending = null;
    return false;
  }
  const fragment = window.location.hash;
  if (fragment || window.location.search) {
    const match = /^#([A-Za-z0-9_-]{43})$/.exec(fragment);
    pending = null;
    try {
      window.history.replaceState(window.history.state, "", EVENT_LINK_PATH);
      pending = match?.[1] ?? null;
    } catch {
      pending = null;
    }
  }
  return true;
}

export function discardEventLink(): void {
  pending = null;
}

/** The page takes it once: the one of the address, or the one she had before she went to sign in. */
export function takeEventLink(): string | null {
  const link = pending;
  pending = null;
  try {
    const kept = window.sessionStorage.getItem(KEPT);
    window.sessionStorage.removeItem(KEPT);
    return link ?? (kept && /^[A-Za-z0-9_-]{43}$/.test(kept) ? kept : null);
  } catch {
    return link;
  }
}

/** Right before she goes to sign in. Without storage she opens the link again. */
export function keepEventLink(link: string): void {
  try {
    window.sessionStorage.setItem(KEPT, link);
  } catch {
    // Private windows of some browsers have none.
  }
}
