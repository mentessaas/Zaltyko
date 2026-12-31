/**
 * Three screens of before that repeated others: what they did is in Club, in Horario and in the record of each gymnast
 * (docs/producto/pantallas-antiguas.md). Their addresses still arrive from emails and saved links, so they lead there.
 * Nothing is decided here about who may see it: the page it leads to asks again.
 */
type Query = Readonly<Record<string, string | string[] | undefined>>;

const LEADS_TO = {
  groups: ({ groupId }: Query) => (typeof groupId === "string" && groupId ? "/owner/athletes" : "/owner/club"),
  classes: () => "/owner/calendar",
  enrollments: () => "/owner/athletes",
} as const;

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function mergedScreenHref(screen: keyof typeof LEADS_TO, query: Query): string {
  const path = LEADS_TO[screen](query);
  const kept = new URLSearchParams();
  for (const name of ["organizationId", "locationId", "groupId"]) {
    const value = query[name];
    if (typeof value === "string" && UUID.test(value) && !(path === "/owner/calendar" && name === "groupId")) kept.set(name, value);
  }
  return kept.size ? `${path}?${kept}` : path;
}
