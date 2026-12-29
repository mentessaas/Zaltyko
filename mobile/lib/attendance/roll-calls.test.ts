import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => new Map<string, string>());
const post = vi.hoisted(() => vi.fn());
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (key: string) => phone.get(key) ?? null,
    setItem: async (key: string, value: string) => void phone.set(key, value),
    removeItem: async (key: string) => void phone.delete(key),
    getAllKeys: async () => [...phone.keys()],
    multiGet: async (keys: string[]) => keys.map((key) => [key, phone.get(key) ?? null]),
    multiRemove: async (keys: string[]) => keys.forEach((key) => phone.delete(key)),
  },
}));
vi.mock('expo-haptics', () => ({}));
vi.mock('react-native', () => ({ AppState: { addEventListener: vi.fn() } }));
vi.mock('@/lib/api/client', async () => {
  class ApiError extends Error {
    constructor(
      readonly problem: string,
      message: string,
      readonly status = 0
    ) {
      super(message);
    }
  }
  return { ApiError, apiPost: post };
});

import { ApiError } from '@/lib/api/client';
import { LEOTARD_COLORS, LEOTARD_CUTS } from '@/lib/club-design';
import type { ClubClass } from '@/lib/club/contracts';

import { saveList, sendWaiting } from './send';
import { markStore } from './store';
import type { QueuedMark } from './types';
import { defaultMarkDate, entriesOf } from './use-roll-calls';

const STARTS = '2026-12-24T16:30:00.000Z';
const gymnast = (id: string, mark: ClubClass['gymnasts'][number]['mark'] = null) => ({
  id,
  athleteId: `a-${id}`,
  name: `${id} Vidal`,
  trial: false,
  mark,
  recordedAt: mark ? STARTS : null,
});
const lesson = (...gymnasts: ClubClass['gymnasts']): ClubClass => ({
  id: 's1',
  today: true,
  cancelled: false,
  name: 'Base 3',
  look: { color: LEOTARD_COLORS[0], cut: LEOTARD_CUTS[0], shape: 'leotard' },
  startsAt: STARTS,
  endsAt: '2026-12-24T18:00:00.000Z',
  timezone: 'Europe/Madrid',
  locationId: 'l1',
  place: 'Tapiz',
  coachNames: [],
  gymnasts,
});
const none = () => undefined;
const at = '2026-12-24T16:40:00.000Z';
const answered = (outcome: 'applied' | 'superseded' = 'applied') =>
  post.mockImplementation(async (_path: string, body: { entries: { enrollmentId: string }[] }) => ({
    results: body.entries.map(({ enrollmentId }) => ({ enrollmentId, outcome, recordedAt: at })),
  }));
const list = (ids: string[]) => ({
  userId: 'u1',
  organizationId: 'o1',
  sessionId: 's1',
  entries: ids.map((id) => ({ enrollmentId: id, status: 'present' as const, markedAt: new Date(at), seenRecordedAt: null })),
});

afterEach(() => vi.useRealTimers());
beforeEach(() => {
  // The class is of a fixed day, and a mark is never more than some days old.
  vi.useFakeTimers({ now: Date.parse('2026-12-24T16:45:00.000Z'), toFake: ['Date'] });
  phone.clear();
  post.mockReset();
});

describe('what a list says when it is saved', () => {
  it('records who was tapped when she was tapped, and the others with an older date', () => {
    const item = lesson(gymnast('Alma'), gymnast('Noa'));
    const { entries } = entriesOf(item, { Noa: { mark: 'absent', at } }, none, false);
    expect(entries.map(({ enrollmentId, status }) => [enrollmentId, status])).toEqual([
      ['Alma', 'present'],
      ['Noa', 'absent'],
    ]);
    // Any mark somebody did make wins over "nobody said anything".
    // Asked twice, the clock may have moved a millisecond.
    expect(Math.abs(entries[0]!.markedAt.getTime() - defaultMarkDate(item).getTime())).toBeLessThan(1000);
    expect(entries[0]!.markedAt.getTime()).toBeLessThan(Date.parse(STARTS));
    expect(entries[1]!.markedAt.toISOString()).toBe(at);
  });

  it('before the class only notes who gave notice', () => {
    const item = lesson(gymnast('Alma'), gymnast('Noa'));
    expect(entriesOf(item, { Noa: { mark: 'excused', at } }, none, true).entries.map(({ enrollmentId }) => enrollmentId)).toEqual(['Noa']);
  });

  it('correcting sends only what changed', () => {
    const item = lesson(gymnast('Alma', 'present'), gymnast('Noa', 'absent'));
    expect(entriesOf(item, { Noa: { mark: 'late', at } }, none, false).entries.map(({ enrollmentId, status }) => [enrollmentId, status])).toEqual([['Noa', 'late']]);
    expect(entriesOf(item, {}, none, false).entries).toEqual([]);
  });

  it('keeps what the coach meant when the server turned it down', () => {
    const refused = { key: 'k', status: 'late', markedAt: at } as QueuedMark;
    const item = lesson(gymnast('Alma'));
    expect(entriesOf(item, {}, () => refused, false).entries[0]).toMatchObject({ status: 'late', markedAt: new Date(at) });
    // The server already says it: nothing waits any more.
    expect(entriesOf(lesson(gymnast('Alma', 'late')), {}, () => refused, false)).toEqual({ entries: [], settled: ['k'] });
  });
});

describe('sending a list', () => {
  it('leaves nothing on the phone when the server has it all', async () => {
    answered();
    const result = await saveList(list(['Alma', 'Noa']));
    expect(result).toMatchObject({ kind: 'saved', replaced: [] });
    expect(post).toHaveBeenCalledTimes(1);
    expect(post.mock.calls[0]![1]).toMatchObject({ organizationId: 'o1', entries: [{ sessionId: 's1', enrollmentId: 'Alma' }, { enrollmentId: 'Noa' }] });
    expect(await markStore.listQueued()).toEqual([]);
  });

  it('with no signal keeps it on the phone, and it leaves by itself later, once', async () => {
    post.mockRejectedValue(new ApiError('offline', ''));
    expect(await saveList(list(['Alma', 'Noa']))).toMatchObject({ kind: 'waiting', signedOut: false });
    expect(await markStore.listQueued()).toHaveLength(2);
    answered();
    expect(await sendWaiting('u1')).toMatchObject({ sent: 2, remaining: 0 });
    post.mockClear();
    await sendWaiting('u1');
    expect(post).not.toHaveBeenCalled();
  });

  it('never sends the marks of somebody else who used this phone', async () => {
    post.mockRejectedValue(new ApiError('offline', ''));
    await saveList(list(['Alma']));
    answered();
    post.mockClear();
    await sendWaiting('u2');
    expect(post).not.toHaveBeenCalled();
    expect(await markStore.listQueued()).toHaveLength(1);
  });

  it('says that she has to come in again when the session is over', async () => {
    post.mockRejectedValue(new ApiError('signed-out', '', 401));
    expect(await saveList(list(['Alma']))).toMatchObject({ kind: 'waiting', signedOut: true });
  });

  it('one that the server refuses does not take the others with it', async () => {
    post.mockImplementation(async (_path: string, body: { entries: { enrollmentId: string }[] }) => {
      if (body.entries.some(({ enrollmentId }) => enrollmentId === 'Gone')) throw new ApiError('refused', '', 404);
      return { results: body.entries.map(({ enrollmentId }) => ({ enrollmentId, outcome: 'applied', recordedAt: at })) };
    });
    const result = await saveList(list(['Alma', 'Gone', 'Noa']));
    expect(result).toMatchObject({ kind: 'rejected', enrollmentIds: ['Gone'] });
    expect(result.confirmed.map(({ athleteId }) => athleteId).sort()).toEqual(['Alma', 'Noa']);
  });

  it('tells when a later mark of somebody else stayed', async () => {
    answered('superseded');
    expect(await saveList(list(['Alma']))).toMatchObject({ kind: 'saved', replaced: ['Alma'] });
  });
});
