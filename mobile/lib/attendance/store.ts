import AsyncStorage from '@react-native-async-storage/async-storage';

import type { QueuedMark } from './types';

/** The marks made with no signal. `queue.ts` only knows this part of the store of the web. */
export interface OfflineStore {
  putQueued(mark: QueuedMark): Promise<void>;
  getQueued(key: string): Promise<QueuedMark | undefined>;
  listQueued(): Promise<QueuedMark[]>;
  deleteQueued(key: string): Promise<void>;
}

const PREFIX = 'zaltyko:mark:';
const parse = (text: string | null): QueuedMark[] => {
  try {
    return text ? [JSON.parse(text) as QueuedMark] : [];
  } catch {
    return [];
  }
};

/** One entry per mark, so that the phone going off in the middle loses none of the others. */
export const markStore: OfflineStore = {
  putQueued: (mark) => AsyncStorage.setItem(PREFIX + mark.key, JSON.stringify(mark)),
  getQueued: async (key) => parse(await AsyncStorage.getItem(PREFIX + key))[0],
  listQueued: async () => {
    const keys = (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith(PREFIX));
    return keys.length ? (await AsyncStorage.multiGet(keys)).flatMap(([, text]) => parse(text)) : [];
  },
  deleteQueued: (key) => AsyncStorage.removeItem(PREFIX + key),
};
