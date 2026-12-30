import { StatusBar } from 'expo-status-bar';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState } from 'react';
import {
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Button, useAnnounce, Words } from '@/components/club/controls';
import { Mark } from '@/components/club/Icon';
import { webUrl } from '@/lib/api/client';
import { useSession } from '@/lib/auth/SessionProvider';
import { LEOTARD_COLORS, LEOTARD_CUTS } from '@/lib/club-design';
import { font, INK } from '@/lib/ui/theme';

/** The wall of the web's home: always by day, like it. */
const WALL = LEOTARD_COLORS[6].light;
const WAVE = LEOTARD_CUTS[2].path;

/** The web tells her to come back here once she has her password, instead of opening her club there. */
const FORGOTTEN = `/auth/forgot-password?next=${encodeURIComponent('/auth/redirect?origen=app')}`;

/** The door: the same account as on the web. New clubs and forgotten passwords go through the web. */
export default function SignInScreen() {
  const { top, bottom } = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  // «Abrir la app», pressed in the window of the web that is over this screen.
  useEffect(() => {
    const link = Linking.addEventListener('url', () => {
      // Only iPhone can close it, and only while it is open.
      if (process.env.EXPO_OS === 'ios') void WebBrowser.dismissBrowser().catch(() => undefined);
    });
    return () => link.remove();
  }, []);
  const { signIn, trySample } = useSession();
  // What is typed stays in the phone's own fields: the screen is not painted again at each letter.
  const typed = useRef({ email: '', password: '' });
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useAnnounce(problem);
  const second = useRef<TextInput>(null);
  // While she writes, the button has to be in sight: the gymnast gives up her place.
  const [writing, setWriting] = useState(false);
  useEffect(() => {
    const listeners = [
      Keyboard.addListener('keyboardWillShow', () => setWriting(true)),
      Keyboard.addListener('keyboardDidShow', () => setWriting(true)),
      Keyboard.addListener('keyboardDidHide', () => setWriting(false)),
    ];
    return () => listeners.forEach((listener) => listener.remove());
  }, []);
  // She takes what the words, the fields and the buttons leave, so that nothing falls off the screen.
  const gymnast = Math.min(330, Math.max(170, height - top - bottom - (problem ? 620 : 550)));
  const enter = async () => {
    if (busy) return;
    const { email, password } = typed.current;
    if (!email.trim() || !password) return setProblem('Escribe tu correo y tu contraseña.');
    setBusy(true);
    setProblem(null);
    try {
      setProblem(await signIn(email, password));
    } catch {
      setProblem('No hemos podido entrar. Vuelve a intentarlo.');
    } finally {
      setBusy(false);
    }
  };
  const field = {
    minHeight: 56,
    borderRadius: 16,
    paddingHorizontal: 16,
    fontFamily: font.text,
    fontSize: 17,
    color: INK,
    backgroundColor: '#fff',
  };

  return (
    <View style={{ flex: 1, backgroundColor: WALL }}>
      {/* The wall is always yellow, also at night. */}
      <StatusBar style="dark" />
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%" viewBox="0 0 64 72" preserveAspectRatio="xMidYMid slice">
          <Path d={WAVE} fill="#ffe28a" />
        </Svg>
      </View>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: 'space-between',
            gap: 18,
            paddingTop: top + 12,
            paddingBottom: bottom + 16,
            paddingHorizontal: 20,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Mark color={INK} size={38} />
            <Words weight="display" size={23} style={{ color: INK }}>
              Zaltyko
            </Words>
          </View>
          {writing ? null : (
            <Image
              source={require('../assets/gimnasta/pirueta-violeta-quieta.webp')}
              accessibilityIgnoresInvertColors
              accessible={false}
              resizeMode="contain"
              style={{ height: gymnast, width: '100%' }}
            />
          )}
          <View style={{ gap: 12 }}>
            <Words accessibilityRole="header" weight="heavy" size={42} style={{ color: INK, lineHeight: 43 }}>
              Entra en tu club
            </Words>
            <TextInput
              onChangeText={(text) => {
                typed.current.email = text;
              }}
              accessibilityLabel="Tu correo"
              placeholder="Tu correo"
              placeholderTextColor="#5a5f80"
              autoCapitalize="none"
              autoComplete="email"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="username"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={({ nativeEvent }) => {
                typed.current.email = nativeEvent.text;
                second.current?.focus();
              }}
              maxFontSizeMultiplier={1.5}
              style={field}
            />
            <TextInput
              ref={second}
              onChangeText={(text) => {
                typed.current.password = text;
              }}
              accessibilityLabel="Tu contraseña"
              placeholder="Tu contraseña"
              placeholderTextColor="#5a5f80"
              secureTextEntry
              autoCapitalize="none"
              autoComplete="current-password"
              textContentType="password"
              returnKeyType="go"
              onSubmitEditing={({ nativeEvent }) => {
                typed.current.password = nativeEvent.text;
                void enter();
              }}
              maxFontSizeMultiplier={1.5}
              style={field}
            />
            {problem ? (
              <Words accessibilityLiveRegion="assertive" weight="semi" style={{ color: '#8f1d0a' }}>
                {problem}
              </Words>
            ) : null}
            <Button tone="onSun" wide title="Entrar" busy={busy} onPress={() => void enter()} />
            <Button tone="soft" wide title="Probar con un club de ejemplo" onPress={() => void trySample()} />
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
              }}
            >
              <Quiet title="He olvidado la contraseña" path={FORGOTTEN} />
              <Quiet title="Crear mi club" path="/auth/register?role=owner&origen=app" />
            </View>
            {writing ? null : (
              <Words size={15} style={{ color: INK }}>
                ¿Te ha invitado tu club? Abre primero la invitación de tu correo.
              </Words>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function Quiet({ title, path }: { title: string; path: string }) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => void WebBrowser.openBrowserAsync(webUrl(path))}
      style={({ pressed }) => ({ minHeight: 46, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
    >
      <Words weight="semi" style={{ color: INK, textDecorationLine: 'underline' }}>
        {title}
      </Words>
    </Pressable>
  );
}
