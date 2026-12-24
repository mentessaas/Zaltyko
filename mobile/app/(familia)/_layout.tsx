import { Tabs } from 'expo-router';

import { type MenuItems, TabBar } from '@/components/club/TabBar';
import { useSession } from '@/lib/auth/SessionProvider';

export default function FamilyLayout() {
  const { state } = useSession();
  const notices = state.status === 'in' && Boolean(state.session.family?.notices);
  const items: MenuItems = {
    familia: { label: 'Hoy', icon: 'hoy' },
    cuotas: { label: 'Cuotas', icon: 'cobros' },
    ...(notices ? { avisos: { label: 'Avisos', icon: 'avisos' } as const } : {}),
  };
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...props} items={items} />}>
      <Tabs.Screen name="familia" />
      <Tabs.Screen name="cuotas" />
      <Tabs.Protected guard={notices}>
        <Tabs.Screen name="avisos" />
      </Tabs.Protected>
    </Tabs>
  );
}
