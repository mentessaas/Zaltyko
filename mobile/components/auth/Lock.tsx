import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { AppState, View } from 'react-native';

import { Button, Words } from '@/components/club/controls';
import { Icon } from '@/components/club/Icon';
import { useSession } from '@/lib/auth/SessionProvider';
import { authenticate, needsReauth, recordActiveNow } from '@/lib/biometrics';
import { useClub } from '@/lib/ui/theme';

/** Half a minute away and it asks for her face or her finger again: it has names of minors. */
const AWAY_SECONDS = 30;

export function Lock({ children }: { children: ReactNode }) {
  const club = useClub();
  const { state, signOut } = useSession();
  const inside = state.status === 'in';
  const [locked, setLocked] = useState(false);
  const asking = useRef(false);

  const unlock = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    if (await authenticate('Entra en Zaltyko')) {
      await recordActiveNow().catch(() => undefined);
      setLocked(false);
    }
    asking.current = false;
  }, []);

  useEffect(() => {
    if (!inside) return;
    const look = async () => {
      if (asking.current || !(await needsReauth(AWAY_SECONDS))) return;
      setLocked(true);
      await unlock();
    };
    void look();
    const changes = AppState.addEventListener('change', (next) => {
      if (next === 'active') void look();
      // Face ID itself makes the app inactive for a moment: that is not leaving.
      else if (next === 'background' && !asking.current) void recordActiveNow().catch(() => undefined);
    });
    return () => changes.remove();
  }, [inside, unlock]);

  const closed = inside && locked;
  return (
    <View style={{ flex: 1 }}>
      {/* What was being written stays there, out of sight and out of reach. */}
      <View
        style={{ flex: 1, opacity: closed ? 0 : 1 }}
        pointerEvents={closed ? 'none' : 'auto'}
        accessibilityElementsHidden={closed}
        importantForAccessibility={closed ? 'no-hide-descendants' : 'auto'}
      >
        {children}
      </View>
      {closed ? (
        <View
          accessibilityViewIsModal
          style={{
            position: 'absolute',
            inset: 0,
            alignItems: 'center',
            justifyContent: 'center',
            gap: 16,
            padding: 28,
            backgroundColor: club.bg,
          }}
        >
          <Icon name="candado" size={54} color={club.go} />
          <Words accessibilityRole="header" weight="display" size={28} style={{ textAlign: 'center' }}>
            Zaltyko está cerrada
          </Words>
          <Words tone="soft" style={{ textAlign: 'center' }}>
            Ábrela con tu cara, tu huella o el código del móvil.
          </Words>
          <View style={{ alignItems: 'center', gap: 6 }}>
            <View>
              <Button title="Abrir" onPress={() => void unlock()} />
            </View>
            <Button
              tone="ghost"
              title="Salir de la cuenta"
              onPress={() => {
                setLocked(false);
                void signOut();
              }}
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}
