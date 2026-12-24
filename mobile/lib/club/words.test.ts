import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({ Linking: {}, Platform: { OS: 'ios', Version: '27.0' } }));
vi.mock('@react-native-async-storage/async-storage', () => ({ default: {} }));
vi.mock('expo-notifications', () => ({}));

import { LEOTARD_COLORS, LEOTARD_CUTS } from '@/lib/club-design';
import { SpanishList } from '@/lib/polyfills';
import { toRemind } from '@/lib/reminders';

import type { ClubClass } from './contracts';

describe('joining names without Intl.ListFormat', () => {
  it('says the same as the browser', () => {
    const real = new Intl.ListFormat('es', { type: 'conjunction' });
    const list = new SpanishList();
    for (const names of [[], ['Alma'], ['Alma', 'Noa'], ['Alma', 'Noa', 'Vera'], ['Alma', 'Irene'], ['Noa', 'Hilda'], ['agua', 'hielo']]) {
      expect(list.format(names)).toBe(real.format(names));
    }
    // Browsers miss the one with an accent.
    expect(list.format(['Eva', 'Íñigo'])).toBe('Eva e Íñigo');
  });
});

describe('the reminder of a list', () => {
  const lesson = (id: string, hour: string, mark: 'present' | null, extra: Partial<ClubClass> = {}): ClubClass => ({
    id,
    today: true,
    cancelled: false,
    name: id,
    look: { color: LEOTARD_COLORS[0], cut: LEOTARD_CUTS[0], shape: 'leotard' },
    startsAt: `2026-12-24T${hour}:00.000Z`,
    endsAt: '2026-12-24T22:00:00.000Z',
    timezone: 'Europe/Madrid',
    locationId: 'l',
    place: '',
    coachNames: [],
    gymnasts: [{ id: 'g', athleteId: 'a', name: 'Alma', trial: false, mark, recordedAt: null }],
    ...extra,
  });

  it('is only for lists of today that nobody took, ten minutes in', () => {
    const found = toRemind(
      [
        lesson('Base 3', '17:00', null),
        lesson('Taken', '17:00', 'present'),
        lesson('Off', '17:00', null, { cancelled: true }),
        lesson('Yesterday', '17:00', null, { today: false }),
        lesson('Empty', '17:00', null, { gymnasts: [] }),
        lesson('Gone', '16:00', null),
      ],
      new Date('2026-12-24T16:30:00.000Z')
    );
    expect(found.map(({ item, at }) => [item.id, at.toISOString()])).toEqual([['Base 3', '2026-12-24T17:10:00.000Z']]);
  });
});
