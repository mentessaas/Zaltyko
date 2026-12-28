import { EVENT_LINK_PATH } from "@/modules/club-events/domain/club-event-link";

/**
 * The secret of the link of an event between clubs (ADR-0038): `/evento#<43 letters>`. Like the ones of the invitations it is taken out of
 * the address before anything else reads it. Unlike them it stays in this tab, so that signing in, reloading and going back still find the
 * event: it opens a poster, not an account.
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
    // A link that was cut on the way never opens the event that this tab had before.
    if (fragment && !match) forgetEventLink();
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

/** The one of the address, or the last one that this tab opened. Without storage she opens the link again. */
export function takeEventLink(): string | null {
  const link = pending;
  pending = null;
  try {
    if (link) window.sessionStorage.setItem(KEPT, link);
    const kept = window.sessionStorage.getItem(KEPT);
    return kept && /^[A-Za-z0-9_-]{43}$/.test(kept) ? kept : link;
  } catch {
    return link;
  }
}

/** It does not work any more: nothing to come back to. */
export function forgetEventLink(): void {
  try {
    window.sessionStorage.removeItem(KEPT);
  } catch {
    // Private windows of some browsers have none.
  }
}
