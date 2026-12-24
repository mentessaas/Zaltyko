import { Tabs } from 'expo-router';

import { type MenuItems, TabBar } from '@/components/club/TabBar';
import { useSession } from '@/lib/auth/SessionProvider';

/** The five sections of the club. A coach has three: the server refuses the others anyway. */
export default function ClubLayout() {
  const { club } = useSession();
  const items: MenuItems = {
    hoy: { label: 'Hoy', icon: 'hoy' },
    gimnastas: { label: 'Gimnastas', icon: 'gimnastas' },
    horario: { label: 'Horario', icon: 'horario' },
    ...(club?.sections.fees ? { cobros: { label: 'Cobros', icon: 'cobros' } as const } : {}),
    ...(club?.sections.club ? { club: { label: 'Club', icon: 'club' } as const } : {}),
  };
  return (
    <Tabs
      // Another club is another set of screens: nothing of the one before is left.
      key={club?.organizationId}
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <TabBar {...props} items={items} />}
    >
      <Tabs.Screen name="hoy" />
      <Tabs.Screen name="gimnastas" />
      <Tabs.Screen name="horario" />
      <Tabs.Protected guard={Boolean(club?.sections.fees)}>
        <Tabs.Screen name="cobros" />
      </Tabs.Protected>
      <Tabs.Protected guard={Boolean(club?.sections.club)}>
        <Tabs.Screen name="club" />
      </Tabs.Protected>
    </Tabs>
  );
}
