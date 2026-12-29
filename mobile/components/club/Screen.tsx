import { useRouter } from 'expo-router';
import { type ReactNode, type Ref, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '@/lib/api/client';
import { useSession } from '@/lib/auth/SessionProvider';
import { useClub } from '@/lib/ui/theme';

import { Button, Words } from './controls';
import { Icon, Mark } from './Icon';
import { TAB_BAR } from './TabBar';

/** Whose club it is, and the account. The same on every main screen. */
export function TopBar() {
  return (
    <View>
      <Bar />
      <SampleNotice />
    </View>
  );
}

function Bar() {
  const club = useClub();
  const router = useRouter();
  const { club: seat, view, state } = useSession();
  const academies = state.status === 'in' ? state.session.family?.academies : undefined;
  const name = view === 'family' ? (academies?.length === 1 ? academies[0]?.name : 'Zaltyko') : seat?.name;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54 }}>
      <Mark color={club.go} />
      <Words weight="display" size={19} numberOfLines={1} style={{ flex: 1 }}>
        {name ?? 'Zaltyko'}
      </Words>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Tu cuenta"
        onPress={() => router.push('/cuenta')}
        style={({ pressed }) => ({
          width: 46,
          height: 46,
          borderRadius: 23,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: pressed ? club.fill2 : club.fill,
        })}
      >
        <Icon name="cuenta" color={club.ink} />
      </Pressable>
    </View>
  );
}

/** Whoever is trying the app knows it at every moment, and how to leave. */
function SampleNotice() {
  const club = useClub();
  const { sample, signOut } = useSession();
  if (!sample) return null;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginTop: 10,
        borderRadius: 18,
        borderCurve: 'continuous',
        paddingLeft: 16,
        paddingRight: 6,
        paddingVertical: 6,
        backgroundColor: club.fill,
      }}
    >
      <Words style={{ flex: 1 }}>Club de ejemplo. Toca lo que quieras: no se guarda nada.</Words>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Salir del club de ejemplo"
        onPress={() => void signOut()}
        style={({ pressed }) => ({
          minHeight: 48,
          justifyContent: 'center',
          paddingHorizontal: 12,
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <Words weight="semi">Salir</Words>
      </Pressable>
    </View>
  );
}

/** Nothing is read behind the clock nor under the menu. Android does not blur it by itself. */
export function Edges({ inner = false }: { inner?: boolean }) {
  const club = useClub();
  const { top, bottom } = useSafeAreaInsets();
  return (
    <>
      {inner ? null : (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, height: top, backgroundColor: club.bg }}
        />
      )}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: Math.max(bottom, 10) + TAB_BAR / 2,
          backgroundColor: club.bg,
        }}
      />
    </>
  );
}

interface ScreenProps {
  children: ReactNode;
  /** Pulling down reads it again. */
  onRefresh?: () => void;
  refreshing?: boolean;
  /** Always within reach of the thumb, over the menu. */
  footer?: ReactNode;
  /** A screen of its own, with the header of the system. */
  inner?: boolean;
  scroller?: Ref<ScrollView>;
}

export function Screen({ children, onRefresh, refreshing = false, footer, inner = false, scroller }: ScreenProps) {
  const club = useClub();
  const { top, bottom } = useSafeAreaInsets();
  const menu = Math.max(bottom, 10) + TAB_BAR;
  const [height, setHeight] = useState(76);
  const covered = menu + (footer ? height + 6 : 0);
  return (
    <View style={{ flex: 1, backgroundColor: club.bg }}>
      <ScrollView
        ref={scroller}
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior={inner ? 'automatic' : 'never'}
        scrollIndicatorInsets={{ bottom: covered }}
        contentContainerStyle={{
          paddingTop: inner ? 12 : top + 4,
          paddingHorizontal: 16,
          paddingBottom: covered + 24,
          gap: 28,
        }}
        refreshControl={
          onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={club.soft} /> : undefined
        }
      >
        {inner ? null : <TopBar />}
        {children}
      </ScrollView>
      <Edges inner={inner} />
      {footer ? (
        <View
          onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
          style={{ position: 'absolute', left: 0, right: 0, bottom: menu + 6 }}
        >
          {footer}
        </View>
      ) : null}
    </View>
  );
}

/** The question of the screen, answered. */
export function Title({ children, detail }: { children: ReactNode; detail?: ReactNode }) {
  return (
    <View style={{ gap: 4, marginTop: -14 }}>
      <Words accessibilityRole="header" size={31} weight="display">
        {children}
      </Words>
      {detail ? <Words tone="soft">{detail}</Words> : null}
    </View>
  );
}

/** Reading for the first time: never "there is nothing" before knowing it. */
export function Loading() {
  const club = useClub();
  return (
    <View accessibilityLabel="Cargando" style={{ paddingVertical: 60, alignItems: 'center' }}>
      <ActivityIndicator size="large" color={club.go} />
    </View>
  );
}

export function Trouble({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <Quiet
      text={error instanceof ApiError ? error.message : 'No hemos podido abrir esta pantalla.'}
      action={<Button tone="ink" title="Volver a intentarlo" onPress={onRetry} />}
    />
  );
}

/** Nothing here, or something to know, with what to do about it. */
export function Quiet({ text, action }: { text: string; action?: ReactNode }) {
  const club = useClub();
  return (
    <View style={{ gap: 14, borderRadius: 26, borderCurve: 'continuous', padding: 22, backgroundColor: club.fill }}>
      <Words size={18}>{text}</Words>
      {action}
    </View>
  );
}

/** What is on screen was kept on the phone. */
export function KeptNotice({ at }: { at?: number }) {
  if (!at) return null;
  const hour = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' }).format(new Date(at));
  return <Quiet text={`Sin conexión. Ves lo que había a las ${hour}.`} />;
}
