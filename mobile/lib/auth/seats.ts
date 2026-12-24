import { keepOnlyClubs } from '@/lib/api/kept';
import { queryClient } from '@/lib/api/queries';
import type { AppSession } from '@/lib/club/contracts';
import { unplanReminders } from '@/lib/reminders';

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
