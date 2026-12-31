import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, View } from 'react-native';
import { FullWindowOverlay } from 'react-native-screens';

import { Button, Words } from '@/components/club/controls';
import { Icon, Mark } from '@/components/club/Icon';
import { Wall } from '@/components/club/Stage';
import { useSession } from '@/lib/auth/SessionProvider';
import { authenticate, needsReauth, recordActiveNow } from '@/lib/biometrics';
import { INK } from '@/lib/ui/theme';

/** Half a minute away and it asks for her face or her finger again: it has names of minors. */
const AWAY_SECONDS = 30;

/**
 * `covered`: only the mark, while it is decided and in the list of open apps.
 * `locked`: it asks for her face, her finger or the code of the phone.
 */
type Door = 'open' | 'covered' | 'locked';

export function Lock({ children }: { children: ReactNode }) {
  const { state, signOut, sample } = useSession();
  // The sample club has nobody's data to guard.
  const inside = state.status === 'in' && !sample;
  const [door, setDoor] = useState<Door>('covered');
  /** The last try did not open it: without a word it would look like a button that does nothing. */
  const [failed, setFailed] = useState(false);
  const asking = useRef(false);
  const locked = useRef(false);

  const unlock = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    setFailed(false);
    if (await authenticate('Entra en Zaltyko')) {
      locked.current = false;
      await recordActiveNow().catch(() => undefined);
      setDoor('open');
    } else setFailed(true);
    asking.current = false;
  }, []);

  useEffect(() => {
    if (!inside) return;
    const look = async () => {
      if (asking.current) return;
      if (!locked.current && !(await needsReauth(AWAY_SECONDS))) return setDoor('open');
      locked.current = true;
      setDoor('locked');
      await unlock();
    };
    void look();
    const changes = AppState.addEventListener('change', (next) => {
      if (next === 'active') return void look();
      // Asking for her face makes the app inactive for a moment: that is not leaving.
      if (asking.current || locked.current) return;
      setDoor('covered');
      // Never while it is locked: closing the app and opening it again would be a way in.
      if (next === 'background') void recordActiveNow().catch(() => undefined);
    });
    return () => {
      changes.remove();
      locked.current = false;
      setDoor('covered');
    };
  }, [inside, unlock]);

  const shut = inside && door !== 'open';
  const cover = shut ? (
    <Cover locked={door === 'locked'} failed={failed} onOpen={() => void unlock()} onLeave={() => void signOut()} />
  ) : null;
  return (
    <View style={{ flex: 1 }}>
      {/* What was being written stays there, out of sight and out of reach. */}
      <View
        style={{ flex: 1 }}
        pointerEvents={shut ? 'none' : 'auto'}
        accessibilityElementsHidden={shut}
        importantForAccessibility={shut ? 'no-hide-descendants' : 'auto'}
      >
        {children}
      </View>
      {/* On iPhone a screen on top of another one (the account) is outside this view: only a window over all of them covers it. */}
      {cover && Platform.OS === 'ios' ? <FullWindowOverlay>{cover}</FullWindowOverlay> : cover}
    </View>
  );
}

interface CoverProps {
  locked: boolean;
  failed: boolean;
  onOpen: () => void;
  onLeave: () => void;
}

function Cover({ locked, failed, onOpen, onLeave }: CoverProps) {
  const [leaving, setLeaving] = useState(false);
  return (
    <View
      accessibilityViewIsModal
      style={{
        position: 'absolute',
        inset: 0,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 16,
        padding: 28,
      }}
    >
      <Wall of="zaltyko" />
      {locked ? (
        <>
          <Icon name="candado" size={54} color={INK} />
          <Words accessibilityRole="header" weight="display" size={28} style={{ textAlign: 'center', color: INK }}>
            Zaltyko está cerrada
          </Words>
          <Words accessibilityLiveRegion="polite" style={{ textAlign: 'center', color: INK }}>
            {failed
              ? 'No se ha podido comprobar que eres tú. Pulsa «Abrir» para probar otra vez.'
              : 'Ábrela con tu cara, tu huella o el código del móvil.'}
          </Words>
          <View>
            <Button tone="onSun" title="Abrir" onPress={onOpen} />
          </View>
          <View>
            <Button
              tone="ghostOnSun"
              title="Salir de la cuenta"
              busy={leaving}
              onPress={() => {
                setLeaving(true);
                onLeave();
              }}
            />
          </View>
        </>
      ) : (
        <Mark color={INK} size={96} />
      )}
    </View>
  );
}
