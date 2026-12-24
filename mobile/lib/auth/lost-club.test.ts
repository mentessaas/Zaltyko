import { beforeEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => new Map<string, string>());
const unplan = vi.hoisted(() => vi.fn(async () => undefined));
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
vi.mock('react-native', () => ({ AppState: { addEventListener: vi.fn() }, Linking: {}, Platform: { OS: 'ios' } }));
vi.mock('expo-notifications', () => ({ cancelAllScheduledNotificationsAsync: unplan }));
vi.mock('./supabase', () => {
  const session = async () => ({ data: { session: { access_token: 'one' } }, error: null });
  return { supabase: { auth: { getSession: session, refreshSession: session } }, API_BASE: 'https://club.test' };
});

import { queryClient, todayRead, weekRead } from '@/lib/api/queries';
import { sendWaiting } from '@/lib/attendance/send';
import { recordMark } from '@/lib/attendance/queue';
import { markStore } from '@/lib/attendance/store';
import type { AppSession } from '@/lib/club/contracts';

import { askAgainAfterNo, settleIn } from './seats';

const [LOST, STAYS] = ['0a000000-0000-4000-8000-000000000001', '0b000000-0000-4000-8000-000000000002'];
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const no = (status: number, type: string) => () => json(status, { type: `https://zaltyko.com/problems/${type}`, status });
const day = () => json(200, { data: { classes: [] } });
const session = (...ids: string[]) => ({ clubs: ids.map((organizationId) => ({ organizationId })) }) as AppSession;

/** What each club answers. */
let answers: Record<string, () => Response | Promise<Response>>;
/** In which ones the server says that she is. */
let seats: () => Response | Promise<Response>;
const fetched = vi.fn(async (url: string, init?: { body?: string }) => {
  if (url.endsWith('app/session')) return seats();
  const asked = new URL(url).searchParams.get('organizationId') ?? JSON.parse(init?.body ?? '{}').organizationId;
  return answers[asked]!();
});
/** What is kept, without the start that all share. */
const kept = () => [...phone.keys()].map((key) => key.replace('zaltyko:kept:', '')).sort();
const today = (club: string) => queryClient.fetchQuery({ ...todayRead('u1', club), staleTime: 0, retry: false });
const week = (club: string, site: string | null = null) =>
  queryClient.fetchQuery({ ...weekRead('u1', club, site), staleTime: 0, retry: false });
const OF_LOST = [`today:u1:${LOST}:`, `week:u1:${LOST}::`];
const OF_STAYS = [`today:u1:${STAYS}:`, `week:u1:${STAYS}::`];

beforeEach(async () => {
  vi.useRealTimers();
  vi.stubGlobal('fetch', fetched);
  fetched.mockClear();
  unplan.mockClear();
  queryClient.clear();
  phone.clear();
  answers = { [LOST]: day, [STAYS]: day };
  seats = () => json(200, { data: session(LOST, STAYS) });
  // She works in two clubs, and is the mother of a gymnast.
  for (const club of [LOST, STAYS]) await Promise.all([today(club), week(club)]);
  phone.set('zaltyko:kept:family:u1:athlete', JSON.stringify({ savedAt: Date.now(), data: {} }));
  phone.set('zaltyko:kept:session:u1', JSON.stringify({ savedAt: Date.now(), data: session(LOST, STAYS) }));
  await settleIn('u1', session(LOST, STAYS));
  expect(kept()).toEqual(['family:u1:athlete', 'session:u1', ...OF_LOST, ...OF_STAYS].sort());
});

describe('a club she is no longer in', () => {
  it.each([
    ['404, the club is not hers', no(404, 'not-found')],
    ['403, no site of it is hers', no(403, 'location-scope-denied')],
  ])('goes away whole with a %s, and the other one stays', async (_, answer) => {
    answers[LOST] = answer;
    await expect(today(LOST)).rejects.toThrow();
    expect(kept()).toEqual(['family:u1:athlete', 'session:u1', ...OF_STAYS].sort());
    // Nor does it stay in memory under the no.
    expect(queryClient.getQueryData(['today', 'u1', LOST, null])).toBeUndefined();
    expect(queryClient.getQueryData(['today', 'u1', STAYS, null])).toEqual({ classes: [] });
  });

  it.each<[string, () => Response | Promise<Response>]>([
    ['no signal', () => Promise.reject(new TypeError('Network request failed'))],
    ['500', () => json(500, { type: 'https://zaltyko.com/problems/not-found' })],
    ['503', () => json(503, {})],
    ['401', no(401, 'authentication-required')],
    ['429', () => json(429, { error: 'RATE_LIMIT_EXCEEDED' })],
    ['a 404 that is not of Zaltyko', () => new Response('<html>Not found</html>', { status: 404 })],
    ['a 403 that is not of Zaltyko', () => json(403, { error: 'Forbidden' })],
    ['a 400', no(400, 'invalid-app-query')],
  ])('nothing goes away with %s', async (_, answer) => {
    answers[LOST] = answer;
    await Promise.allSettled([today(LOST), week(LOST)]);
    expect(kept()).toEqual(['family:u1:athlete', 'session:u1', ...OF_LOST, ...OF_STAYS].sort());
  });

  it('goes away when she comes back and it is not among her clubs, without asking for it', async () => {
    fetched.mockClear();
    await settleIn('u1', session(STAYS));
    expect(kept()).toEqual(['family:u1:athlete', 'session:u1', ...OF_STAYS].sort());
    expect(queryClient.getQueryCache().findAll({ queryKey: ['today', 'u1', LOST] })).toEqual([]);
    // The phone does not go on asking for the lists of that club.
    expect(unplan).toHaveBeenCalledTimes(1);
    expect(fetched).not.toHaveBeenCalled();
  });

  it('is not written back by an answer that was on its way', async () => {
    let arrive: (answer: Response) => void = () => undefined;
    answers[LOST] = () => new Promise((resolve) => (arrive = resolve));
    const late = week(LOST);
    await vi.waitFor(() => expect(fetched).toHaveBeenCalledTimes(5));
    answers[LOST] = no(404, 'not-found');
    await expect(today(LOST)).rejects.toThrow();
    arrive(day());
    await late;
    expect(kept()).toEqual(['family:u1:athlete', 'session:u1', ...OF_STAYS].sort());
  });

  it('a gymnast who is no longer of a family takes only what is hers', async () => {
    const { readKeeping } = await import('@/lib/api/kept');
    const { ApiError } = await import('@/lib/api/client');
    const refused = readKeeping('family:u1:athlete', async () => {
      throw new ApiError('refused', 'No la encontramos.', 404, 'not-found');
    });
    await expect(refused).rejects.toThrow('No la encontramos.');
    expect(kept()).toEqual(['session:u1', ...OF_LOST, ...OF_STAYS].sort());
  });
});

describe('after a no, in which clubs she is', () => {
  const asks = (url: string) => fetched.mock.calls.filter(([asked]) => asked.endsWith(url)).length;
  const watch = () => {
    const [renew, signedOut] = [vi.fn(), vi.fn()];
    const stop = askAgainAfterNo('u1', renew, signedOut);
    return { renew, signedOut, stop };
  };

  it('is asked again, once, and the answer reaches the screen', async () => {
    answers[LOST] = no(404, 'not-found');
    seats = () => json(200, { data: session(STAYS) });
    const { renew, stop } = watch();
    await expect(today(LOST)).rejects.toThrow();
    await vi.waitFor(() => expect(renew).toHaveBeenCalledWith(session(STAYS)));
    expect(asks('app/session')).toBe(1);
    stop();
  });

  it('changes nothing when there is no answer, and signs her out only when the server says so', async () => {
    answers[LOST] = no(404, 'not-found');
    seats = () => json(503, {});
    const { renew, signedOut, stop } = watch();
    await expect(today(LOST)).rejects.toThrow();
    await vi.waitFor(() => expect(asks('app/session')).toBe(1));
    seats = no(401, 'authentication-required');
    await expect(today(LOST)).rejects.toThrow();
    await vi.waitFor(() => expect(signedOut).toHaveBeenCalledTimes(1));
    expect(renew).not.toHaveBeenCalled();
    stop();
  });

  it('says nothing about who came in next, when she has already left', async () => {
    let arrive: (answer: Response) => void = () => undefined;
    answers[LOST] = no(404, 'not-found');
    seats = () => new Promise((resolve) => (arrive = resolve));
    const { renew, signedOut, stop } = watch();
    await expect(today(LOST)).rejects.toThrow();
    await vi.waitFor(() => expect(asks('app/session')).toBe(1));
    stop();
    seats = no(401, 'authentication-required');
    arrive(no(401, 'authentication-required')());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect([renew.mock.calls, signedOut.mock.calls]).toEqual([[], []]);
  });

  it('is not asked when it was the signal, or the server, that failed', async () => {
    const { stop } = watch();
    // With nothing kept to show instead, the screen gets the error.
    phone.clear();
    answers[LOST] = () => json(500, {});
    await expect(today(LOST)).rejects.toThrow();
    answers[LOST] = () => Promise.reject(new TypeError('Network request failed'));
    await expect(today(LOST)).rejects.toThrow();
    expect(asks('app/session')).toBe(0);
    stop();
  });

  it('keeps the day again when it was only one site that she lost', async () => {
    seats = () => json(200, { data: session(LOST, STAYS) });
    const { stop } = watch();
    const { QueryObserver } = await import('@tanstack/react-query');
    // Hoy is open behind Horario, as in the app.
    const closeToday = new QueryObserver(queryClient, { ...todayRead('u1', LOST), staleTime: 60_000 }).subscribe(
      () => undefined
    );
    answers[LOST] = no(403, 'location-scope-denied');
    const refused = week(LOST, 'old-site');
    await expect(refused).rejects.toThrow();
    answers[LOST] = day;
    await vi.waitFor(() => expect(kept()).toContain(`today:u1:${LOST}:`));
    closeToday();
    stop();
  });
});

describe('the marks she could not send', () => {
  const mark = (academyId: string, sessionId: string, athleteId: string) =>
    recordMark(markStore, { source: 'owner', userId: 'u1', academyId, sessionId, athleteId, status: 'present' });
  const states = async () =>
    (await markStore.listQueued()).map(({ academyId, state }) => `${academyId}:${state}`).sort();

  it('are refused at once, stay without being sent again, and the ones of the other club leave', async () => {
    await mark(LOST, 's1', 'e1');
    await mark(LOST, 's1', 'e2');
    await mark(LOST, 's2', 'e1');
    await mark(STAYS, 's3', 'e3');
    fetched.mockClear();
    answers = {
      [LOST]: no(403, 'forbidden'),
      [STAYS]: () => json(200, { data: { results: [{ enrollmentId: 'e3', outcome: 'applied', recordedAt: '' }] } }),
    };
    expect(await sendWaiting('u1')).toMatchObject({ sent: 1, failed: 3, remaining: 0, lostClubs: [LOST] });
    // One question for that club, not one for each mark.
    expect(fetched).toHaveBeenCalledTimes(2);
    expect(await states()).toEqual([`${LOST}:failed`, `${LOST}:failed`, `${LOST}:failed`]);
    expect(kept().filter((name) => !name.startsWith('zaltyko:mark'))).toEqual(
      ['family:u1:athlete', 'session:u1', ...OF_STAYS].sort()
    );
    await sendWaiting('u1');
    expect(fetched).toHaveBeenCalledTimes(2);
  });

  it('a class that is no longer there is not a club that is no longer hers', async () => {
    await mark(LOST, 's1', 'e1');
    answers[LOST] = no(404, 'not-found');
    expect(await sendWaiting('u1')).toMatchObject({ failed: 1, lostClubs: [] });
    expect(kept()).toEqual(expect.arrayContaining(OF_LOST));
  });
});
