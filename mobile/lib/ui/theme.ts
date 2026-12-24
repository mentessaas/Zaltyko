import { useColorScheme } from 'react-native';

import { CLUB_COLORS } from '@/lib/club-design';

/** Gabarito for titles and names on cloth, Figtree for everything else, as on the web. */
export const font = {
  heavy: 'Gabarito-ExtraBold',
  display: 'Gabarito-Bold',
  text: 'Figtree-Regular',
  semi: 'Figtree-SemiBold',
  bold: 'Figtree-Bold',
} as const;

const flat = (colors: (typeof CLUB_COLORS)['light' | 'dark'], dark: boolean) => ({
  dark,
  bg: colors.bg,
  ink: colors.ink,
  soft: colors.soft,
  fill: colors.fill,
  fill2: colors['fill-2'],
  line: colors.line,
  go: colors.go,
  goInk: colors['go-ink'],
  due: colors.due,
  done: dark ? '#7fe0b4' : '#08754a',
});
export type Club = ReturnType<typeof flat>;
const LIGHT = flat(CLUB_COLORS.light, false);
const DARK = flat(CLUB_COLORS.dark, true);

export const useClub = (): Club => (useColorScheme() === 'dark' ? DARK : LIGHT);

/** On the cloth of a group, by day and at night. */
export const PAPER = '#ffffff';
export const INK = CLUB_COLORS.light.ink;

/** `amount` of `over` on `under`, in sRGB: what `color-mix` does in the stylesheet of the web. */
export function mix(over: string, under: string, amount: number): string {
  const part = (color: string, at: number) => parseInt(color.slice(at, at + 2), 16);
  return `#${[1, 3, 5]
    .map((at) => Math.round(part(over, at) * amount + part(under, at) * (1 - amount)))
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('')}`;
}
