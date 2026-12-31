import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Alert, Linking, Platform, Pressable, ScrollView, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Part, Words } from '@/components/club/controls';
import { Stage } from '@/components/club/Stage';
import { webUrl } from '@/lib/api/client';
import { queryClient } from '@/lib/api/queries';
import { useSession, useWho } from '@/lib/auth/SessionProvider';
import { authenticate, canLock, isLockEnabled, setLockEnabled } from '@/lib/biometrics';
import { askToBeOnTime, openOnTimeSettings, remindersOn, turnReminders } from '@/lib/reminders';
import { PAPER, useClub } from '@/lib/ui/theme';

/** The account: which club, what the phone does, and leaving. */
export default function AccountScreen() {
  const club = useClub();
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const { choose, view, signOut, waitingMarks, sample } = useSession();
  const { email, session, club: seat } = useWho();
  const [lock, setLock] = useState<boolean | null>(null);
  const [reminders, setReminders] = useState(false);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    void canLock().then(async (can) => setLock(can ? await isLockEnabled() : null));
    void remindersOn().then(setReminders);
  }, []);
  const pick = (choice: Parameters<typeof choose>[0]) => {
    // What was under it may have gone: the club she is no longer in.
    if (router.canGoBack()) router.back();
    else router.replace('/');
    // After it has closed: changing what there is under it in the same moment leaves it open.
    setTimeout(() => choose(choice), 60);
  };
  const leave = async () => {
    const go = () => {
      setLeaving(true);
      void signOut();
    };
    if (!(await waitingMarks())) return go();
    Alert.alert(
      'Tienes una lista sin enviar',
      'Se queda guardada en este móvil siete días. Vuelve a entrar con esta cuenta y se enviará sola.',
      [
        { text: 'Quedarme', style: 'cancel' },
        { text: 'Salir igualmente', style: 'destructive', onPress: go },
      ]
    );
  };
  const open = (path: string) => void WebBrowser.openBrowserAsync(webUrl(path));

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: club.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ gap: 30, padding: 18, paddingBottom: bottom + 30 }}
    >
      <Stage
        of="zaltyko"
        title={sample ? 'Club de ejemplo' : 'Tu cuenta'}
        detail={sample ? 'Toca lo que quieras: no se guarda nada.' : (email ?? 'Tu cuenta de Zaltyko')}
      />

      {session.clubs.length > 1 || (session.clubs.length && session.family) ? (
        <Part title="Qué quieres ver">
          <View style={{ gap: 8 }}>
            {session.clubs.map(({ organizationId, name }) => {
              const on = view === 'club' && seat?.organizationId === organizationId;
              return (
                <Button
                  key={organizationId}
                  wide
                  tone={on ? 'ink' : 'soft'}
                  title={name}
                  onPress={() => pick({ view: 'club', organizationId })}
                />
              );
            })}
            {session.family ? (
              <Button
                wide
                tone={view === 'family' ? 'ink' : 'soft'}
                title="Mi familia"
                onPress={() => pick({ view: 'family' })}
              />
            ) : null}
          </View>
        </Part>
      ) : null}

      <Part title="Este móvil">
        {lock === null || sample ? null : (
          <Choice
            title="Pedir la cara, la huella o el código"
            detail="Al volver después de medio minuto fuera."
            value={lock}
            onChange={(on) => {
              setLock(on);
              if (on) return void setLockEnabled(true);
              // Only she takes the lock off.
              void authenticate('Quitar el candado').then((done) => (done ? setLockEnabled(false) : setLock(true)));
            }}
          />
        )}
        {seat && !sample ? (
          <Choice
            title="Avisarme si falta una lista"
            detail="A los diez minutos de empezar la clase, si nadie la ha pasado."
            value={reminders}
            onChange={(on) => {
              setReminders(on);
              void turnReminders(on).then((done) => {
                if (done) {
                  // Reading the day again is what plans them.
                  void queryClient.invalidateQueries({ queryKey: ['today'] });
                  if (!on || !askToBeOnTime) return;
                  return Alert.alert(
                    'Para que llegue a su hora',
                    'Android pide un permiso más: «Alarmas y recordatorios». Busca Zaltyko en la lista y actívalo. Sin él, el aviso puede llegar hasta una hora tarde.',
                    [
                      { text: 'Ahora no', style: 'cancel' },
                      {
                        text: 'Abrir el permiso',
                        onPress: () => void openOnTimeSettings().catch(() => Linking.openSettings()),
                      },
                    ]
                  );
                }
                setReminders(false);
                Alert.alert('El móvil no deja avisarte', 'Permite los avisos de Zaltyko en los ajustes del móvil.', [
                  { text: 'Ahora no', style: 'cancel' },
                  { text: 'Abrir los ajustes', onPress: () => void Linking.openSettings() },
                ]);
              });
            }}
          />
        ) : null}
        {sample || (lock === null && !seat) ? <Words tone="soft">No hay nada que ajustar.</Words> : null}
      </Part>

      <Part title="Ayuda">
        <View style={{ gap: 8 }}>
          <Button
            tone="soft"
            wide
            title="Escribirnos"
            onPress={() => void Linking.openURL('mailto:hola@zaltyko.com')}
          />
          <Button tone="soft" wide title="Guías" onPress={() => open('/ayuda')} />
          <Button tone="soft" wide title="Privacidad" onPress={() => open('/politica-privacidad')} />
        </View>
      </Part>

      <View style={{ gap: 8 }}>
        <Button
          tone="soft"
          wide
          title={sample ? 'Salir del club de ejemplo' : 'Salir de la cuenta'}
          busy={leaving}
          onPress={() => void leave()}
        />
        {sample ? null : (
          <Button
            tone="ghost"
            wide
            title="Borrar mi cuenta"
            // The browser asks who she is again before erasing anything.
            onPress={() => open('/borrar-cuenta')}
          />
        )}
      </View>
    </ScrollView>
  );
}

function Choice({
  title,
  detail,
  value,
  onChange,
}: {
  title: string;
  detail: string;
  value: boolean;
  onChange: (on: boolean) => void;
}) {
  const club = useClub();
  return (
    // The whole line answers, not only the switch.
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={title}
      accessibilityHint={detail}
      onPress={() => onChange(!value)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60 }}
    >
      <View style={{ flex: 1 }}>
        <Words weight="semi" size={17}>
          {title}
        </Words>
        <Words tone="soft">{detail}</Words>
      </View>
      <Switch
        accessible={false}
        importantForAccessibility="no"
        value={value}
        onValueChange={onChange}
        trackColor={{ true: club.go }}
        thumbColor={Platform.OS === 'android' ? PAPER : undefined}
      />
    </Pressable>
  );
}
