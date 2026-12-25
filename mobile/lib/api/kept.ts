import AsyncStorage from '@react-native-async-storage/async-storage';

import { isNoAnswer, isNotHers, within } from './client';

/**
 * The last answer of each screen, kept on the phone for when there is no
 * signal in the gym. It has names of minors: it lasts a day and a half, and
 * goes away when somebody signs out or the server says that it is not hers.
 */
const PREFIX = 'zaltyko:kept:';
const MAX_AGE_MS = 36 * 3_600_000;
/** Asked and not answered yet. What is forgotten meanwhile is not kept when its answer comes. */
interface Asked {
  name: string;
  forgotten: boolean;
}
const asked = new Set<Asked>();
/** The server has just said no to these: the next time its answer is what counts. */
const denied = new Set<string>();

interface Kept<T> {
  savedAt: number;
  data: T;
}
export type Read<T> = T & {
  /** When it was read, only if it comes from the phone and there is no signal. */
  keptAt?: number;
};

interface Options<T> {
  /** What to show when this was never read: the day, when a class of it is asked for. */
  instead?: string;
  /** With what is kept, how long to wait before showing it. */
  slowMs?: number;
  /** The answer arrived after what was kept had been shown, or it is known that it will not arrive. */
  late?: (data: Read<T>) => void;
  /** The answer that arrived late was a no. */
  refused?: (error: unknown) => void;
}
const SLOW_MS = 1_200;

/** From the server and, with little or no signal, the last one that was read. */
export async function readKeeping<T extends object>(
  name: string,
  read: () => Promise<T>,
  { instead, slowMs = SLOW_MS, late, refused }: Options<T> = {}
): Promise<Read<T>> {
  const mine: Asked = { name, forgotten: false };
  asked.add(mine);
  const reading: Promise<Read<T>> = read()
    .then(async (data) => {
      if (mine.forgotten) return data;
      await AsyncStorage.setItem(PREFIX + name, JSON.stringify({ savedAt: Date.now(), data } satisfies Kept<T>)).catch(
        () => undefined
      );
      return data;
    })
    .finally(() => asked.delete(mine))
    .catch(async (error: unknown) => {
      // A no to one screen of a club is a no to all that is kept of it.
      if (isNotHers(error)) await forgetKept((other) => clubOf(other) === clubOf(name)).catch(() => undefined);
      throw error;
    });
  if (denied.delete(name)) return reading;
  const lastOne = async () => (await lastKept<T>(name)) ?? (instead ? await lastKept<T>(instead) : null);
  const noSignal = ({ data, savedAt }: Kept<T>): Read<T> => ({ ...data, keptAt: savedAt });
  try {
    const data = await within(reading, slowMs);
    if (data) return data;
  } catch (error) {
    const kept = isNoAnswer(error) ? await lastOne() : null;
    if (!kept) throw error;
    return noSignal(kept);
  }
  const kept = await lastOne();
  if (!kept) return reading;
  reading.then(
    (data) => {
      if (!mine.forgotten) late?.(data);
    },
    (error: unknown) => {
      if (mine.forgotten) return;
      if (isNoAnswer(error)) late?.(noSignal(kept));
      else {
        denied.add(name);
        refused?.(error);
      }
    }
  );
  return kept.data;
}

export async function lastKept<T>(name: string, now = Date.now()): Promise<Kept<T> | null> {
  const text = await AsyncStorage.getItem(PREFIX + name).catch(() => null);
  if (!text) return null;
  try {
    const kept = JSON.parse(text) as Kept<T>;
    if (now - kept.savedAt <= MAX_AGE_MS) return kept;
  } catch {
    // Unreadable: the same as not having it.
  }
  await AsyncStorage.removeItem(PREFIX + name).catch(() => undefined);
  return null;
}

/** All of it, when somebody signs out; or only some names. */
export async function forgetKept(which: (name: string) => boolean = () => true): Promise<void> {
  for (const one of asked) if (which(one.name)) one.forgotten = true;
  const keys = await AsyncStorage.getAllKeys();
  await AsyncStorage.multiRemove(
    keys.filter((key) => key.startsWith(PREFIX) && which(key.slice(PREFIX.length)))
  );
}

/** `today:who:club:…` and `week:who:club:…` are of one club. Any other name is only itself. */
const clubOf = (name: string) => /^(?:today|week):([^:]+:[^:]+)/.exec(name)?.[1] ?? name;

export const forgetClub = (userId: string, organizationId: string) =>
  forgetKept((name) => clubOf(name) === `${userId}:${organizationId}`);

/** Of the clubs of this person, only these stay on the phone. */
export const keepOnlyClubs = (userId: string, organizationIds: readonly string[]) =>
  forgetKept((name) => {
    const club = clubOf(name);
    return club.startsWith(`${userId}:`) && !organizationIds.some((id) => club === `${userId}:${id}`);
  });

/** What is too old, whoever it was of. */
export async function sweepKept(): Promise<void> {
  const keys = await AsyncStorage.getAllKeys();
  for (const key of keys) if (key.startsWith(PREFIX)) await lastKept(key.slice(PREFIX.length));
}
