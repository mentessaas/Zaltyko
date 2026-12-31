const KEPT = ["organizationId", "locationId", "sessionId"] as const;
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** The sign-in for a page that an email opens: whoever has to sign in comes back to the same club and class. */
export function signInHref(path: string, asked: Record<string, string | string[] | undefined>): string {
  const query = new URLSearchParams();
  for (const key of KEPT) {
    const value = asked[key];
    if (typeof value === "string" && UUID.test(value)) query.set(key, value);
  }
  return `/auth/login?next=${encodeURIComponent(query.size ? `${path}?${query}` : path)}`;
}
