import * as WebBrowser from 'expo-web-browser';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Words } from '@/components/club/controls';
import { Mark } from '@/components/club/Icon';
import { Doorway } from '@/components/club/Stage';
import { webUrl } from '@/lib/api/client';
import { useSession } from '@/lib/auth/SessionProvider';
import { INK } from '@/lib/ui/theme';

/** Signed in, and nothing to show: she has no club yet, or it could not be read. */
export default function NoClubScreen() {
  const { top, bottom } = useSafeAreaInsets();
  const { state, retry, signOut } = useSession();
  const trouble = state.status === 'trouble';
  const email = state.status === 'in' || state.status === 'trouble' ? state.who.email : null;
  return (
    <Doorway>
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'center',
          gap: 16,
          paddingTop: top + 12,
          paddingBottom: bottom + 16,
          paddingHorizontal: 22,
        }}
      >
        <Mark color={INK} size={48} />
        <Words accessibilityRole="header" weight="display" size={33} style={{ color: INK }}>
          {trouble ? 'No hemos podido abrir tu club' : 'Todavía no estás en ningún club'}
        </Words>
        <Words size={18} style={{ color: INK }}>
          {trouble
            ? state.message
            : `Si tu club ya usa Zaltyko, pide que te inviten a ${email ?? 'tu correo'} y abre el enlace del mensaje. Si el club es tuyo, créalo en la web. ¿Entrenas por tu cuenta? Tu biblioteca y tus planes de clase también están en la web.`}
        </Words>
        <View style={{ gap: 8, paddingTop: 6 }}>
          <Button tone="onSun" title="Volver a mirar" onPress={retry} />
          {trouble ? null : (
            <>
              <Button
                tone="paper"
                title="Crear mi club en la web"
                onPress={() => void WebBrowser.openBrowserAsync(webUrl('/owner/setup'))}
              />
              {/* The account of a coach without a club lives on the web: the app only opens clubs and families. */}
              <Button
                tone="paper"
                title="Mis planes de clase en la web"
                onPress={() => void WebBrowser.openBrowserAsync(webUrl('/entrenadora'))}
              />
            </>
          )}
          <Button tone="ghostOnSun" title="Salir de la cuenta" onPress={() => void signOut()} />
        </View>
      </ScrollView>
    </Doorway>
  );
}
