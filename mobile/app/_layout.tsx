import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import { Stack, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform, Pressable, useWindowDimensions } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Lock } from '@/components/auth/Lock';
import { Words } from '@/components/club/controls';
import { queryClient } from '@/lib/api/queries';
import { SessionProvider, useSession } from '@/lib/auth/SessionProvider';
import { font, useClub } from '@/lib/ui/theme';

void SplashScreen.preventAutoHideAsync();

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export default function RootLayout() {
  const [ready] = useFonts({
    'Gabarito-Bold': require('../assets/fonts/Gabarito-Bold.ttf'),
    'Gabarito-ExtraBold': require('../assets/fonts/Gabarito-ExtraBold.ttf'),
    'Figtree-Regular': require('../assets/fonts/Figtree-Regular.ttf'),
    'Figtree-SemiBold': require('../assets/fonts/Figtree-SemiBold.ttf'),
    'Figtree-Bold': require('../assets/fonts/Figtree-Bold.ttf'),
  });
  if (!ready) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <SessionProvider>
            <Lock>
              <Screens />
            </Lock>
            <StatusBar style="auto" />
          </SessionProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function Screens() {
  const club = useClub();
  const router = useRouter();
  const { fontScale } = useWindowDimensions();
  const { state, view } = useSession();
  const loading = state.status === 'loading';
  useEffect(() => {
    if (!loading) SplashScreen.hide();
  }, [loading]);

  // A reminder of a list opens that list.
  const tapped = Notifications.useLastNotificationResponse();
  const sessionId = tapped?.notification.request.content.data?.sessionId;
  useEffect(() => {
    if (view !== 'club' || typeof sessionId !== 'string') return;
    router.navigate({ pathname: '/hoy', params: { sessionId, at: String(Date.now()) } });
    // Once: it does not come back when she changes club or opens the app tomorrow.
    Notifications.clearLastNotificationResponse();
  }, [router, sessionId, view]);

  if (loading) return null;
  return (
    <Stack
      // The words are not measured again by themselves when she changes the size of the letters.
      key={fontScale}
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: club.bg },
        headerTintColor: club.ink,
        headerStyle: { backgroundColor: club.bg },
        headerTitleStyle: { fontFamily: font.display, fontSize: 19 },
        headerShadowVisible: false,
      }}
    >
      <Stack.Protected guard={state.status === 'out'}>
        <Stack.Screen name="entrar" />
      </Stack.Protected>
      <Stack.Protected guard={state.status === 'trouble' || (state.status === 'in' && view === null)}>
        <Stack.Screen name="sin-club" />
      </Stack.Protected>
      <Stack.Protected guard={view === 'club'}>
        <Stack.Screen name="(club)" />
      </Stack.Protected>
      <Stack.Protected guard={view === 'family'}>
        <Stack.Screen name="(familia)" />
      </Stack.Protected>
      <Stack.Protected guard={state.status === 'in'}>
        <Stack.Screen
          name="cuenta"
          options={{
            presentation: 'modal',
            headerShown: true,
            // The screen says it itself, on its cloth.
            title: Platform.OS === 'ios' ? '' : 'Tu cuenta',
            // Android has its arrow; on iPhone a sheet has nothing to press.
            headerRight:
              Platform.OS === 'ios'
                ? () => (
                    <Pressable
                      accessibilityRole="button"
                      hitSlop={12}
                      onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
                      style={{ paddingHorizontal: 10 }}
                    >
                      <Words weight="semi">Cerrar</Words>
                    </Pressable>
                  )
                : undefined,
          }}
        />
      </Stack.Protected>
    </Stack>
  );
}
