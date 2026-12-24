import { Redirect } from 'expo-router';

import { useSession } from '@/lib/auth/SessionProvider';

/** Straight to where she works. */
export default function Index() {
  const { state, view } = useSession();
  if (state.status === 'out') return <Redirect href="/entrar" />;
  if (view === 'club') return <Redirect href="/hoy" />;
  if (view === 'family') return <Redirect href="/familia" />;
  return <Redirect href="/sin-club" />;
}
