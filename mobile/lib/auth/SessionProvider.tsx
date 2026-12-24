import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, type ReactNode, use, useCallback, useEffect, useMemo, useState } from 'react';

import { apiGet, ApiError, isNotHers, within } from '@/lib/api/client';
import { forgetKept, readKeeping, sweepKept } from '@/lib/api/kept';
import { queryClient } from '@/lib/api/queries';
import { countPending, purgeExpiredQueue } from '@/lib/attendance/queue';
import { sendWaiting } from '@/lib/attendance/send';
import { markStore } from '@/lib/attendance/store';
import type { AppSession, ClubSeat } from '@/lib/club/contracts';
import { recordActiveNow } from '@/lib/biometrics';
import { cancelReminders } from '@/lib/reminders';

import { settleIn } from './seats';
import { forgetSession, supabase } from './supabase';

/** Who used this phone last: with no signal an old session cannot be renewed, and her lists are still hers. */
const WHO = 'zaltyko:who';
const CHOICE = 'zaltyko:choice';
/** How long the logo waits for an old session to be renewed. */
const START_MS = 3_000;
/** Longer than any request: the answer of the server, or that there is none. */
const ANSWER_MS = 60_000;

interface Who {
  id: string;
  email: string | null;
}
type View = 'club' | 'family';
interface Choice {
  organizationId?: string;
  view?: View;
  /** For who works in several sites, one at a time. */
  siteId?: string;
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
  /** The site to read; null when all of them are read together. */
  siteId: string | null;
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

  /** Nothing of hers stays on the phone but the marks that wait to be sent (seven days at most). */
  const leave = useCallback(async () => {
    setChoice({});
    setState({ status: 'out' });
    queryClient.clear();
    await Promise.allSettled([
      forgetSession(),
      forgetKept(),
      cancelReminders(),
      AsyncStorage.multiRemove([WHO, CHOICE]),
    ]);
  }, []);

  /** What the server has just said of her, on screen and on the phone. */
  const renew = useCallback((who: Who, session: AppSession) => {
    setState((now) => (now.status === 'in' && now.who.id === who.id ? { ...now, session } : now));
    void settleIn(who.id, session).catch(() => undefined);
  }, []);

  const enter = useCallback(
    async (who: Who) => {
      try {
        const session = await readKeeping(`session:${who.id}`, () => apiGet<AppSession>('app/session'), {
          // Straight in with what the phone knows of her; her seats are looked at behind.
          slowMs: 0,
          late: (fresh) => renew(who, fresh),
          refused: (error) => {
            if (error instanceof ApiError && error.problem === 'signed-out') void leave();
          },
        });
        setState({ status: 'in', who, session });
        void settleIn(who.id, session).catch(() => undefined);
        // What was marked with no signal leaves as soon as she is back.
        void sendWaiting(who.id).catch(() => undefined);
      } catch (error) {
        if (error instanceof ApiError && error.problem === 'signed-out') await leave();
        else {
          setState({
            status: 'trouble',
            who,
            message: error instanceof ApiError ? error.message : 'No hemos podido abrir tu club.',
          });
        }
      }
    },
    [leave, renew]
  );

  const start = useCallback(async () => {
    // What is too old goes away even if nobody opens its screen again.
    void Promise.allSettled([sweepKept(), purgeExpiredQueue(markStore)]);
    const asking = supabase.auth.getSession();
    const [quick, before, chosen] = await Promise.all([
      within(asking, START_MS),
      AsyncStorage.getItem(WHO).catch(() => null),
      AsyncStorage.getItem(CHOICE).catch(() => null),
    ]);
    if (chosen) setChoice(JSON.parse(chosen) as Choice);
    if (!quick && before) return enter(JSON.parse(before) as Who);
    const { data, error } = quick ?? (await asking);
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
      if (event === 'SIGNED_OUT') void leave();
    });
    return () => data.subscription.unsubscribe();
  }, [leave, start]);

  // A no in any screen may be that she is not of that club any more: in which ones she is, is asked again.
  const who = state.status === 'in' ? state.who : null;
  useEffect(() => {
    if (!who) return;
    return queryClient.getQueryCache().subscribe((event) => {
      if (event.type !== 'updated' || event.action.type !== 'error' || !isNotHers(event.action.error)) return;
      readKeeping(`session:${who.id}`, () => apiGet<AppSession>('app/session'), { slowMs: ANSWER_MS }).then(
        (session) => {
          // With no answer what is on screen stays as it is.
          if (!session.keptAt) renew(who, session);
        },
        (error: unknown) => {
          if (error instanceof ApiError && error.problem === 'signed-out') void leave();
        }
      );
    });
  }, [leave, renew, who]);

  const value = useMemo<SessionValue>(() => {
    const session = state.status === 'in' ? state.session : null;
    const club =
      session?.clubs.find(({ organizationId }) => organizationId === choice.organizationId) ??
      session?.clubs[0] ??
      null;
    const view: View | null =
      choice.view === 'family' && session?.family ? 'family' : club ? 'club' : session?.family ? 'family' : null;
    const siteId =
      !club || club.wholeClub
        ? null
        : ((club.sites.find(({ id }) => id === choice.siteId) ?? club.sites[0])?.id ?? null);
    return {
      state,
      club,
      view,
      siteId,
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
        // She has just written her password: her face is not asked for as well.
        await recordActiveNow().catch(() => undefined);
        await enter(who);
        return null;
      },
      waitingMarks: () => (state.status === 'in' ? countPending(markStore, state.who.id) : Promise.resolve(0)),
      signOut: async () => {
        // Only this phone: she may be working on another one. With no signal the server is not told.
        await within(supabase.auth.signOut({ scope: 'local' }), 4_000).catch(() => undefined);
        await leave();
      },
    };
  }, [choice, enter, leave, start, state]);

  return <SessionContext value={value}>{children}</SessionContext>;
}
