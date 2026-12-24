import AsyncStorage from '@react-native-async-storage/async-storage';

import { isOffline } from './client';

/**
 * The last answer of each screen, kept on the phone for when there is no
 * signal in the gym. It has names of minors: it lasts a day and a half and
 * goes away when somebody signs out.
 */
const PREFIX = 'zaltyko:kept:';
const MAX_AGE_MS = 36 * 3_600_000;

interface Kept<T> {
  savedAt: number;
  data: T;
}
export type Read<T> = T & {
  /** When it was read, only if it comes from the phone. */
  keptAt?: number;
};

export async function readKeeping<T extends object>(name: string, read: () => Promise<T>): Promise<Read<T>> {
  const key = PREFIX + name;
  try {
    const data = await read();
    await AsyncStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), data } satisfies Kept<T>)).catch(
      () => undefined
    );
    return data;
  } catch (error) {
    if (!isOffline(error)) throw error;
    const kept = await lastKept<T>(name);
    if (!kept) throw error;
    return { ...kept.data, keptAt: kept.savedAt };
  }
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

export async function forgetKept(): Promise<void> {
  const keys = await AsyncStorage.getAllKeys();
  await AsyncStorage.multiRemove(keys.filter((key) => key.startsWith(PREFIX)));
}
