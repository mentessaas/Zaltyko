import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { Image, type ImageSourcePropType, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { LEOTARD_COLORS, LEOTARD_CUTS } from '@/lib/club-design';
import { INK, mix, PAPER } from '@/lib/ui/theme';

import { Words } from './controls';

const colour = (id: string) => LEOTARD_COLORS.find((one) => one.id === id)!.light;
const cut = (id: string) => LEOTARD_CUTS.find((one) => one.id === id)!.path;

/** Who waits in each part that has no group to take its colour from: the same ones as on the web. */
const STAGES = {
  cuotas: {
    wall: colour('esmeralda'),
    path: cut('diag'),
    gymnast: require('../../assets/gimnasta/mortal-esmeralda-quieta.webp') as ImageSourcePropType,
  },
  avisos: {
    wall: colour('mandarina'),
    path: cut('side'),
    gymnast: require('../../assets/gimnasta/rueda-mandarina-quieta.webp') as ImageSourcePropType,
  },
  zaltyko: {
    wall: colour('violeta'),
    path: cut('wave'),
    gymnast: require('../../assets/gimnasta/pirueta-violeta-quieta.webp') as ImageSourcePropType,
  },
} as const;

/** The light side of a leotard as a wall, the same one by day and at night. */
export function Wall({ of }: { of: keyof typeof STAGES }) {
  const { wall, path } = STAGES[of];
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: wall }]}>
      <Svg width="100%" height="100%" viewBox="0 0 64 72" preserveAspectRatio="xMidYMid slice">
        <Path d={path} fill={mix(wall, PAPER, 0.62)} />
      </Svg>
    </View>
  );
}

/** The heading of a screen without a group: its cloth and its gymnast. The words are ink, by day and at night. */
export function Stage({ of, title, detail }: { of: keyof typeof STAGES; title: ReactNode; detail?: ReactNode }) {
  return (
    <View style={{ overflow: 'hidden', borderRadius: 28, borderCurve: 'continuous' }}>
      <Wall of={of} />
      <Image
        source={STAGES[of].gymnast}
        accessibilityIgnoresInvertColors
        accessible={false}
        resizeMode="contain"
        style={{ position: 'absolute', top: -6, right: -8, width: 128, height: 128 }}
      />
      <View style={{ gap: 6, minHeight: 150, justifyContent: 'flex-end', padding: 20 }}>
        <Words accessibilityRole="header" size={31} weight="display" style={{ color: INK, paddingRight: 92 }}>
          {title}
        </Words>
        {detail ? (
          <Words size={17} style={{ color: INK }}>
            {detail}
          </Words>
        ) : null}
      </View>
    </View>
  );
}

/** A whole screen on the yellow of the door: nobody is in a club yet. */
export function Doorway({ children }: { children: ReactNode }) {
  return (
    <View style={{ flex: 1 }}>
      <StatusBar style="dark" />
      <Wall of="zaltyko" />
      {children}
    </View>
  );
}
