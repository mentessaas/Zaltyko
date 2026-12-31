const ID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{32}|[^/]*[^a-z0-9/_-][^/]*|[^/]{40,}/giu;

/** Tells our server that a screen broke. Never the message: it can carry names. It must not fail nor wait. */
export function reportScreenError(error: Error & { digest?: string }): void {
  try {
    void fetch("/api/v1/screen-error", {
      method: "POST",
      keepalive: true,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        kind: /^[A-Za-z]{1,40}$/u.test(error.name) ? error.name : "Error",
        path: window.location.pathname.replace(ID, "id").slice(0, 120),
        ...(error.digest ? { digest: error.digest } : {}),
      }),
    }).catch(() => undefined);
  } catch {
    // There is nothing else to do: the screen already says that it failed.
  }
}
