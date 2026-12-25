import { beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ getSession: vi.fn(), refreshSession: vi.fn() }));
vi.mock('@/lib/auth/supabase', () => ({ supabase: { auth }, API_BASE: 'https://club.test/' }));

import { apiGet, ApiError, apiPost, isNotHers } from './client';

const session = (token: string) => ({ data: { session: { access_token: token } }, error: null });
const answer = (status: number, body: unknown) =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
const problemOf = async (work: Promise<unknown>) => {
  const error = await work.then(
    () => null,
    (one: unknown) => one
  );
  if (!(error instanceof ApiError)) throw new Error('expected an ApiError');
  return [error.problem, error.message, error.status];
};
const fetched = vi.fn();

beforeEach(() => {
  vi.stubGlobal('fetch', fetched);
  fetched.mockReset();
  auth.getSession.mockReset().mockResolvedValue(session('one'));
  auth.refreshSession.mockReset().mockResolvedValue(session('two'));
});

describe('talking to the server', () => {
  it('goes with the session of who is in, and without what was not asked', async () => {
    fetched.mockResolvedValue(answer(200, { ok: true, data: { classes: [] } }));
    await expect(apiGet('app/today', { organizationId: 'o1', sessionId: undefined })).resolves.toEqual({ classes: [] });
    const [url, init] = fetched.mock.calls[0]!;
    expect(url).toBe('https://club.test/api/v1/app/today?organizationId=o1');
    expect(init.headers.Authorization).toBe('Bearer one');
  });

  it('renews an old session once, and only once', async () => {
    fetched.mockResolvedValueOnce(answer(401, {})).mockResolvedValueOnce(answer(200, { data: 1 }));
    await expect(apiPost('x', {})).resolves.toBe(1);
    expect(fetched.mock.calls[1]![1].headers.Authorization).toBe('Bearer two');
    fetched.mockReset().mockResolvedValue(answer(401, {}));
    expect((await problemOf(apiGet('x')))[0]).toBe('signed-out');
    expect(fetched).toHaveBeenCalledTimes(2);
  });

  it('no signal is not being signed out', async () => {
    auth.getSession.mockResolvedValue({ data: { session: null }, error: { name: 'AuthRetryableFetchError' } });
    expect((await problemOf(apiGet('x')))[0]).toBe('offline');
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
    expect((await problemOf(apiGet('x')))[0]).toBe('signed-out');
  });

  it("takes a hotel's welcome page for no signal", async () => {
    fetched.mockResolvedValue(answer(200, '<html>Bienvenido</html>'));
    expect((await problemOf(apiGet('x')))[0]).toBe('offline');
  });

  it('knows when it is Zaltyko that says that something is not hers', async () => {
    const asks = (status: number, body: unknown) => {
      fetched.mockResolvedValue(answer(status, body));
      return apiGet('x').catch(isNotHers);
    };
    const type = 'https://zaltyko.com/problems/not-found';
    expect(await asks(404, { type })).toBe(true);
    expect(await asks(403, { type })).toBe(true);
    expect(await asks(409, { type })).toBe(false);
    expect(await asks(404, '<html>Not found</html>')).toBe(false);
    expect(await asks(403, { type: 'https://hotel.test/problems/not-found' })).toBe(false);
  });

  it('says what the server says when it refuses, and never its insides', async () => {
    fetched.mockResolvedValue(answer(404, { title: 'No lo encontramos', detail: 'No encontramos ese club.' }));
    expect(await problemOf(apiGet('x'))).toEqual(['refused', 'No encontramos ese club.', 404]);
    fetched.mockResolvedValue(answer(500, { detail: 'relation "zaltyko.x" does not exist' }));
    const [kind, message] = await problemOf(apiGet('x'));
    expect(kind).toBe('busy');
    expect(message).not.toContain('zaltyko.x');
  });
});
