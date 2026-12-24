import { Stack } from 'expo-router';

import { font, useClub } from '@/lib/ui/theme';

export default function GymnastsLayout() {
  const club = useClub();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: club.bg },
        headerTintColor: club.ink,
        headerStyle: { backgroundColor: club.bg },
        headerTitleStyle: { fontFamily: font.display, fontSize: 19 },
        headerShadowVisible: false,
        headerBackButtonDisplayMode: 'minimal',
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="[athleteId]" options={{ headerShown: true, title: '' }} />
    </Stack>
  );
}
