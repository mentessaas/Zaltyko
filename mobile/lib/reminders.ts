import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';

import type { ClubClass } from '@/lib/club/contracts';

/**
 * "You have not taken the list": the phone itself says it, ten minutes into the
 * class. No server and no push service. Off until somebody turns it on.
 */
const KEY = 'zaltyko:reminders';
const AFTER_MS = 10 * 60_000;

export const remindersOn = async () => (await AsyncStorage.getItem(KEY).catch(() => null)) === '1';

/** False when the phone does not let it. */
export async function turnReminders(on: boolean): Promise<boolean> {
  if (on) {
    const { granted } = await Notifications.requestPermissionsAsync();
    if (!granted) return false;
    await AsyncStorage.setItem(KEY, '1');
    return true;
  }
  await cancelReminders();
  return true;
}
export async function cancelReminders(): Promise<void> {
  await AsyncStorage.removeItem(KEY);
  await Notifications.cancelAllScheduledNotificationsAsync();
}

/** The classes of today whose list is still to be taken, with the hour to say it. */
export const toRemind = (classes: readonly ClubClass[], now: Date) =>
  classes
    .filter(
      (item) => item.today && !item.cancelled && item.gymnasts.length > 0 && item.gymnasts.some(({ mark }) => !mark)
    )
    .map((item) => ({ item, at: new Date(Date.parse(item.startsAt) + AFTER_MS) }))
    .filter(({ at }) => at > now);

/** Each time the day is read: what was taken stops being announced. */
export async function planReminders(classes: readonly ClubClass[], now = new Date()): Promise<void> {
  if (!(await remindersOn())) return;
  await Notifications.cancelAllScheduledNotificationsAsync();
  for (const { item, at } of toRemind(classes, now)) {
    await Notifications.scheduleNotificationAsync({
      // One for each class, even if two reads of the day arrive together.
      identifier: item.id,
      content: {
        title: `Falta la lista de ${item.name}`,
        body: 'Toca a quien no ha venido y guarda. Son tres toques.',
        data: { sessionId: item.id },
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
    });
  }
}
