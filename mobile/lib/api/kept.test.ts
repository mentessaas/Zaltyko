import { beforeEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => new Map<string, string>());
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (key: string) => phone.get(key) ?? null,
    setItem: async (key: string, value: string) => void phone.set(key, value),
    removeItem: async (key: string) => void phone.delete(key),
    getAllKeys: async () => [...phone.keys()],
    multiRemove: async (keys: string[]) => keys.forEach((key) => phone.delete(key)),
  },
}));
vi.mock('@/lib/auth/supabase', () => ({ supabase: { auth: {} }, API_BASE: 'https://club.test' }));

import { ApiError } from './client';
import { forgetKept, readKeeping, sweepKept } from './kept';

const day = (name: string) => ({ name });
const noSignal = async () => {
  throw new ApiError('offline', 'No hay conexión.');
};

/** What was kept is shown; then the answer comes. */
async function readAfter(shown: Promise<unknown>) {
  await vi.advanceTimersByTimeAsync(1_300);
  await shown;
  await vi.advanceTimersByTimeAsync(8_000);
}

beforeEach(() => {
  phone.clear();
  vi.useRealTimers();
});

describe('what is kept for when there is no signal', () => {
  it('shows the last one, and says since when', async () => {
    await expect(readKeeping('day', async () => day('jueves'))).resolves.toEqual({ name: 'jueves' });
    await expect(readKeeping('day', noSignal)).resolves.toEqual({ name: 'jueves', keptAt: expect.any(Number) });
  });

  it('never hides what the server says no to', async () => {
    await readKeeping('day', async () => day('jueves'));
    await expect(
      readKeeping('day', async () => {
        throw new ApiError('refused', 'No encontramos ese club.', 404);
      })
    ).rejects.toThrow('No encontramos ese club.');
    await expect(readKeeping('other', noSignal)).rejects.toThrow('No hay conexión.');
  });

  it('opens the day when a class of it was asked for with no signal', async () => {
    await readKeeping('day', async () => day('jueves'));
    await expect(readKeeping('day:class', noSignal, { instead: 'day' })).resolves.toMatchObject({ name: 'jueves' });
  });

  it('with little signal shows the kept one, and the answer when it comes', async () => {
    await readKeeping('day', async () => day('antes'));
    vi.useFakeTimers();
    const late = vi.fn();
    const slow = () => new Promise<{ name: string }>((resolve) => setTimeout(() => resolve(day('ahora')), 9_000));
    const shown = readKeeping('day', slow, { late });
    await vi.advanceTimersByTimeAsync(1_300);
    // It does not say that there is no signal: that is not known yet.
    await expect(shown).resolves.toEqual({ name: 'antes' });
    expect(late).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(8_000);
    expect(late).toHaveBeenCalledWith({ name: 'ahora' });
  });

  it('says that there is no signal as soon as it is known, and tells when the answer is a no', async () => {
    await readKeeping('day', async () => day('antes'));
    vi.useFakeTimers();
    const fails = (error: Error) => () =>
      new Promise<{ name: string }>((_, reject) => setTimeout(() => reject(error), 9_000));
    const [late, refused] = [vi.fn(), vi.fn()];
    await readAfter(readKeeping('day', fails(new ApiError('offline', 'No hay conexión.')), { late, refused }));
    expect(late).toHaveBeenCalledWith({ name: 'antes', keptAt: expect.any(Number) });
    await readAfter(readKeeping('day', fails(new ApiError('signed-out', 'Vuelve a entrar.', 401)), { refused }));
    expect(refused).toHaveBeenCalledTimes(1);
  });

  it('does not write anything back after somebody signs out', async () => {
    let arrive: (value: { name: string }) => void = () => undefined;
    const reading = readKeeping('day', () => new Promise<{ name: string }>((resolve) => (arrive = resolve)));
    await forgetKept();
    arrive(day('jueves'));
    await reading;
    expect(phone.size).toBe(0);
  });

  it('forgets it after a day and a half', async () => {
    await readKeeping('day', async () => day('jueves'));
    vi.useFakeTimers({ now: Date.now() + 37 * 3_600_000 });
    await sweepKept();
    expect(phone.size).toBe(0);
    await expect(readKeeping('day', noSignal)).rejects.toThrow('No hay conexión.');
  });
});
