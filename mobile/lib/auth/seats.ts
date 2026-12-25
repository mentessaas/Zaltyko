import { apiGet, ApiError, isNotHers } from '@/lib/api/client';
import { keepOnlyClubs, readKeeping } from '@/lib/api/kept';
import { queryClient } from '@/lib/api/queries';
import type { AppSession } from '@/lib/club/contracts';
import { unplanReminders } from '@/lib/reminders';

/** Longer than any request: the answer of the server, or that there is none. */
const ANSWER_MS = 60_000;

/** The clubs she was in the last time the server said it. */
let before: readonly string[] = [];

/**
 * The server has said in which clubs she is: nothing of any other stays on this
 * phone, neither its lists nor the reminders of its classes. Her marks still to
 * be sent have no names and follow their own rule (`attendance/queue.ts`).
 */
export async function settleIn(userId: string, { clubs }: AppSession): Promise<void> {
  const now = clubs.map(({ organizationId }) => organizationId);
  const gone = before.filter((id) => !now.includes(id));
  before = now;
  await keepOnlyClubs(userId, now);
  if (!gone.length) return;
  queryClient.removeQueries({
    predicate: ({ queryKey }) => gone.some((id) => JSON.stringify(queryKey).includes(id)),
  });
  await unplanReminders();
  // Reading the day again plans the ones of the club that is left.
  await queryClient.invalidateQueries({ queryKey: ['today'] });
}

/**
 * A no in any screen may be that she is not of that club any more, or that a
 * site is not hers: in which ones she is, is asked again.
 */
export function askAgainAfterNo(userId: string, renew: (session: AppSession) => void, signedOut: () => void) {
  /** An answer that comes after she has left says nothing about who came in next. */
  let over = false;
  const stop = queryClient.getQueryCache().subscribe((event) => {
    if (event.type !== 'updated' || event.action.type !== 'error' || !isNotHers(event.action.error)) return;
    const from = event.query.queryKey[0];
    readKeeping(`session:${userId}`, () => apiGet<AppSession>('app/session'), { slowMs: ANSWER_MS }).then(
      (session) => {
        // With no answer what is on screen stays as it is.
        if (over || session.keptAt) return;
        renew(session);
        // The no took the day of that club with it. If she is still in it, it is kept again.
        if (from !== 'today') void queryClient.invalidateQueries({ queryKey: ['today', userId] });
      },
      (error: unknown) => {
        if (!over && error instanceof ApiError && error.problem === 'signed-out') signedOut();
      }
    );
  });
  return () => {
    over = true;
    stop();
  };
}
