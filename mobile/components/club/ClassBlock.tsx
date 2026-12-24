import { Pressable, View } from 'react-native';

import type { Leotard as Look } from '@/lib/club-design';
import { PAPER, useClub } from '@/lib/ui/theme';

import { Words } from './controls';
import { Cloth } from './Leotard';

interface ClassBlockProps {
  look: Look;
  hour: string;
  name: string;
  /** One line: the coach, or how its list is going. */
  detail: string;
  /** Something that has to be seen before the rest: it is off, or its list is missing. */
  flag?: string;
  /** Over, or with its list already saved: it steps back. */
  worn?: boolean;
  /** The one open on this screen. */
  current?: boolean;
  onPress: () => void;
}

/** A class of a day: its hour and, on its cloth, whose it is and how it goes. */
export function ClassBlock({
  look,
  hour,
  name,
  detail,
  flag,
  worn = false,
  current = false,
  onPress,
}: ClassBlockProps) {
  const club = useClub();
  const tone = worn ? 'ink' : 'paper';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: current }}
      accessibilityLabel={`${name}, a las ${hour}. ${[flag, detail].filter(Boolean).join('. ')}`}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        transform: [{ scale: pressed ? 0.985 : 1 }],
      })}
    >
      <Words weight="display" size={18} style={{ width: 52, fontVariant: ['tabular-nums'] }}>
        {hour}
      </Words>
      <View
        style={{
          flex: 1,
          borderRadius: 21,
          borderCurve: 'continuous',
          borderWidth: 3,
          padding: 2,
          borderColor: current ? look.color.base : 'transparent',
        }}
      >
        <Cloth
          look={look}
          worn={worn}
          style={{
            minHeight: 66,
            justifyContent: 'center',
            borderRadius: 16,
            paddingHorizontal: 15,
            paddingVertical: 9,
            gap: 2,
          }}
        >
          <Words weight="display" size={19} tone={tone} numberOfLines={1}>
            {name}
          </Words>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 7 }}>
            {flag ? (
              <View style={{ borderRadius: 7, paddingHorizontal: 7, paddingVertical: 1, backgroundColor: PAPER }}>
                <Words size={14} weight="bold" style={{ color: '#b3260f' }}>
                  {flag}
                </Words>
              </View>
            ) : null}
            {detail ? (
              <Words size={15} tone={tone} style={{ color: worn ? club.ink : PAPER }}>
                {detail}
              </Words>
            ) : null}
          </View>
        </Cloth>
      </View>
    </Pressable>
  );
}
