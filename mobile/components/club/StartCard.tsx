import * as WebBrowser from 'expo-web-browser';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { webUrl } from '@/lib/api/client';
import { queryClient } from '@/lib/api/queries';
import { LEOTARD_COLORS, LEOTARD_CUTS } from '@/lib/club-design';
import type { SetupStep } from '@/lib/club/contracts';
import { INK } from '@/lib/ui/theme';

import { Button, Words } from './controls';

const SAY = {
  lista: {
    title: 'Trae a tus gimnastas',
    text: 'Pega tu lista en la web y aquí tendrás la primera lista para pasar. La primera vez te pedirá entrar.',
    button: 'Pegar mi lista',
  },
  horario: {
    title: '¿Cuándo entrena cada grupo?',
    text: 'Pon los días y las horas en la web y aquí tendrás la primera lista para pasar. La primera vez te pedirá entrar.',
    button: 'Poner el horario',
  },
} as const;

/** A club that has just begun: what is missing before the first list, as on the web. */
export function StartCard({ step, organizationId }: { step: SetupStep; organizationId: string }) {
  const say = SAY[step];
  const open = async () => {
    await WebBrowser.openBrowserAsync(
      webUrl(`/owner/setup?${new URLSearchParams({ organizationId, paso: step }).toString()}`)
    );
    // Back from the web: every screen changes with her first gymnasts, not only the one with this card.
    void queryClient.invalidateQueries();
  };
  return (
    <View
      style={{
        overflow: 'hidden',
        borderRadius: 28,
        borderCurve: 'continuous',
        backgroundColor: LEOTARD_COLORS[6].light,
      }}
    >
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%" viewBox="0 0 64 72" preserveAspectRatio="xMidYMid slice">
          <Path d={LEOTARD_CUTS[2].path} fill="#ffe28a" />
        </Svg>
      </View>
      <Image
        source={require('../../assets/gimnasta/pirueta-violeta-quieta.webp')}
        accessibilityIgnoresInvertColors
        accessible={false}
        resizeMode="contain"
        style={{ height: 220, width: '100%', marginTop: 8 }}
      />
      <View style={{ gap: 12, padding: 22, alignItems: 'flex-start' }}>
        <Words accessibilityRole="header" weight="display" size={28} style={{ color: INK }}>
          {say.title}
        </Words>
        <Words size={18} style={{ color: INK }}>
          {say.text}
        </Words>
        <Button tone="onSun" title={say.button} onPress={() => void open()} />
      </View>
    </View>
  );
}
