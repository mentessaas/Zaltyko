/**
 * The invitation of whoever leaves its page to sign in or to open an account, until she comes back to it. As the two fragments
 * (`team-` and `family-invitation-fragment.ts`), it lives only in the memory of this document, never in storage: moving between
 * screens of the app keeps it, and a reload, another tab or going out to Google loses it. Then the link she was sent is touched again.
 */
export const INVITATION_PATHS = ["/staff/accept", "/familia/aceptar"] as const;
export type InvitationPath = (typeof INVITATION_PATHS)[number];
export const isInvitationPath = (path: unknown): path is InvitationPath => INVITATION_PATHS.some((one) => one === path);

let kept: { path: InvitationPath; token: string } | null = null;

export function keepInvitation(path: InvitationPath, token: string | null | undefined): void {
  kept = token ? { path, token } : null;
}

/** Given back once, and only to the page it is of. */
export function takeKeptInvitation(path: InvitationPath): string | null {
  const token = kept?.path === path ? kept.token : null;
  kept = null;
  return token;
}
