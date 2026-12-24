import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, type ReactNode, use, useCallback, useEffect, useMemo, useState } from 'react';

import { apiGet, ApiError } from '@/lib/api/client';
import { forgetKept, readKeeping } from '@/lib/api/kept';
import { queryClient } from '@/lib/api/queries';
import { countPending } from '@/lib/attendance/queue';
import { sendWaiting } from '@/lib/attendance/send';
import { markStore } from '@/lib/attendance/store';
import type { AppSession, ClubSeat } from '@/lib/club/contracts';
import { cancelReminders } from '@/lib/reminders';

import { supabase } from './supabase';

/** Who used this phone last: with no signal an old session cannot be renewed, and her lists are still hers. */
const WHO = 'zaltyko:who';
const CHOICE = 'zaltyko:choice';

interface Who {
  id: string;
  email: string | null;
}
type View = 'club' | 'family';
interface Choice {
  organizationId?: string;
  view?: View;
}

type State =
  | { status: 'loading' }
  | { status: 'out' }
  /** Signed in, and the club could not be read. */
  | { status: 'trouble'; who: Who; message: string }
  | { status: 'in'; who: Who; session: AppSession };

interface SessionValue {
  state: State;
  /** The club on screen, when there is one. */
  club: ClubSeat | null;
  view: View | null;
  choose: (choice: Choice) => void;
  retry: () => void;
  signIn: (email: string, password: string) => Promise<string | null>;
  /** Marks that would be lost by signing out now. */
  waitingMarks: () => Promise<number>;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionValue | null>(null);

export function useSession(): SessionValue {
  const value = use(SessionContext);
  if (!value) throw new Error('useSession outside SessionProvider');
  return value;
}
/** For the screens that only exist when somebody is in. */
export function useWho() {
  const { state, club } = useSession();
  if (state.status !== 'in') throw new Error('useWho before signing in');
  return { userId: state.who.id, email: state.who.email, session: state.session, club };
}
export function useCurrentClub(): ClubSeat {
  const { club } = useSession();
  if (!club) throw new Error('useCurrentClub without a club');
  return club;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [choice, setChoice] = useState<Choice>({});

  const enter = useCallback(async (who: Who) => {
    try {
      const session = await readKeeping(`session:${who.id}`, () => apiGet<AppSession>('app/session'));
      setState({ status: 'in', who, session });
      // What was marked with no signal leaves as soon as she is back.
      void sendWaiting(who.id).catch(() => undefined);
    } catch (error) {
      if (error instanceof ApiError && error.problem === 'signed-out') setState({ status: 'out' });
      else {
        setState({
          status: 'trouble',
          who,
          message: error instanceof ApiError ? error.message : 'No hemos podido abrir tu club.',
        });
      }
    }
  }, []);

  const start = useCallback(async () => {
    const [{ data, error }, before, chosen] = await Promise.all([
      supabase.auth.getSession(),
      AsyncStorage.getItem(WHO).catch(() => null),
      AsyncStorage.getItem(CHOICE).catch(() => null),
    ]);
    if (chosen) setChoice(JSON.parse(chosen) as Choice);
    const user = data.session?.user;
    if (user) {
      const who = { id: user.id, email: user.email ?? null };
      await AsyncStorage.setItem(WHO, JSON.stringify(who)).catch(() => undefined);
      return enter(who);
    }
    if (before && error?.name === 'AuthRetryableFetchError') return enter(JSON.parse(before) as Who);
    setState({ status: 'out' });
  }, [enter]);

  useEffect(() => {
    // Nothing is set before its first wait: the state is already "loading".
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void start();
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') setState({ status: 'out' });
    });
    return () => data.subscription.unsubscribe();
  }, [start]);

  const value = useMemo<SessionValue>(() => {
    const session = state.status === 'in' ? state.session : null;
    const club = session?.clubs.find(({ organizationId }) => organizationId === choice.organizationId) ?? session?.clubs[0] ?? null;
    const view: View | null =
      choice.view === 'family' && session?.family ? 'family' : club ? 'club' : session?.family ? 'family' : null;
    return {
      state,
      club,
      view,
      choose: (next) => {
        const all = { ...choice, ...next };
        setChoice(all);
        void AsyncStorage.setItem(CHOICE, JSON.stringify(all)).catch(() => undefined);
      },
      retry: () => {
        setState({ status: 'loading' });
        void start();
      },
      signIn: async (email, password) => {
        const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (!data.user) {
          return error?.name === 'AuthRetryableFetchError'
            ? 'No hay conexión. Vuelve a intentarlo cuando la tengas.'
            : error?.code === 'email_not_confirmed'
              ? 'Antes tienes que confirmar tu correo: te enviamos un mensaje al crear la cuenta.'
              : 'El correo o la contraseña no coinciden.';
        }
        const who = { id: data.user.id, email: data.user.email ?? null };
        await AsyncStorage.setItem(WHO, JSON.stringify(who)).catch(() => undefined);
        await enter(who);
        return null;
      },
      waitingMarks: () => (state.status === 'in' ? countPending(markStore, state.who.id) : Promise.resolve(0)),
      signOut: async () => {
        await Promise.all([
          forgetKept(),
          cancelReminders(),
          AsyncStorage.multiRemove([WHO, CHOICE]),
          // Only this phone: she may be working on another one.
          supabase.auth.signOut({ scope: 'local' }),
        ]).catch(() => undefined);
        // Her marks without sending stay until she comes back or they expire (seven days).
        queryClient.clear();
        setChoice({});
        setState({ status: 'out' });
      },
    };
  }, [choice, enter, start, state]);

  return <SessionContext value={value}>{children}</SessionContext>;
}
