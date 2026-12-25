import { focusManager, QueryCache, QueryClient, useQuery } from '@tanstack/react-query';
import { AppState } from 'react-native';

import type {
  AthleteList,
  AthleteRecord,
  Club,
  FamilyFees,
  FamilyHome,
  FamilyNotices,
  PendingFees,
  Today,
  Week,
} from '@/lib/club/contracts';

import { ApiError, apiGet, isNotHers } from './client';
import { readKeeping } from './kept';

export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    // What was read before does not stay on screen, nor in memory, under a no.
    onError: (error, query) => {
      if (isNotHers(error)) query.setState({ data: undefined });
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 20_000,
      retry: (times, error) => times < 1 && error instanceof ApiError && error.problem === 'busy',
      // The phone's own opinion of the network is often wrong: asking is what tells.
      networkMode: 'always',
      // While what is on screen comes from the phone, keep asking.
      refetchInterval: (query) => ((query.state.data as { keptAt?: number } | undefined)?.keptAt ? 30_000 : false),
    },
  },
});

// Coming back to the app reads the screen again.
AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));

/** While the next one is read the last one stays, but never the one of another club. */
const sameClub =
  (organizationId: string) =>
  <T>(before: T | undefined, query?: { queryKey: readonly unknown[] }) =>
    query?.queryKey.includes(organizationId) ? before : undefined;

/** A read that is also kept on the phone, under the same name in both places. */
function kept<T extends object>(
  key: readonly (string | null)[],
  read: () => Promise<T>,
  instead?: readonly (string | null)[]
) {
  return {
    queryKey: key,
    queryFn: () =>
      readKeeping(key.join(':'), read, {
        instead: instead?.join(':'),
        late: (data) => void queryClient.setQueryData(key, data),
        // Asked again on its own, the screen says why.
        refused: () => void queryClient.resetQueries({ queryKey: key, exact: true }),
      }),
  };
}

// `kept.ts` knows by the start of these two names (what, who, club) what is of one club.
export const todayRead = (userId: string, organizationId: string, sessionId?: string) =>
  kept(
    ['today', userId, organizationId, sessionId ?? null],
    () => apiGet<Today>('app/today', { organizationId, sessionId }),
    ['today', userId, organizationId, null]
  );
export const weekRead = (userId: string, organizationId: string, locationId: string | null, date?: string) =>
  kept(['week', userId, organizationId, locationId ?? null, date ?? null], () =>
    apiGet<Week>('app/week', { organizationId, locationId, date })
  );

/** The day of a club. `sessionId` brings a class of another day with it. */
export const useToday = (userId: string, organizationId: string, sessionId?: string) =>
  useQuery({ ...todayRead(userId, organizationId, sessionId), placeholderData: sameClub(organizationId) });

export const useWeek = (userId: string, organizationId: string, locationId: string | null, date?: string) =>
  useQuery({ ...weekRead(userId, organizationId, locationId, date), placeholderData: sameClub(organizationId) });

export const useClubHome = (organizationId: string) =>
  useQuery({ queryKey: ['club', organizationId], queryFn: () => apiGet<Club>('app/club', { organizationId }) });

interface GymnastsQuery {
  organizationId: string;
  locationId?: string | null;
  q: string;
  groupId?: string;
}
export const useGymnasts = ({ organizationId, ...query }: GymnastsQuery) =>
  useQuery({
    queryKey: ['gymnasts', organizationId, query],
    queryFn: () => apiGet<AthleteList>('owner/athletes', { organizationId, ...query, pageSize: '100' }),
    placeholderData: sameClub(organizationId),
  });

export const useRecord = (query: { organizationId: string; locationId?: string | null; athleteId: string }) =>
  useQuery({
    queryKey: ['record', query],
    queryFn: () =>
      apiGet<AthleteRecord>(`owner/athletes/${query.athleteId}/record`, {
        organizationId: query.organizationId,
        locationId: query.locationId,
      }),
  });

export const usePendingFees = (organizationId: string) =>
  useQuery({
    queryKey: ['fees', organizationId],
    queryFn: () => apiGet<PendingFees>('owner/billing/pending-fees', { organizationId, pageSize: '100' }),
  });

export const useFamilyHome = (userId: string, athleteId: string) =>
  useQuery(kept(['family', userId, athleteId], () => apiGet<FamilyHome>('app/family', { athleteId })));
export const useFamilyFees = (userId: string) =>
  useQuery(kept(['family-fees', userId], () => apiGet<FamilyFees>('app/family/fees')));
export const useFamilyNotices = (userId: string, enabled = true) =>
  useQuery({ ...kept(['family-notices', userId], () => apiGet<FamilyNotices>('app/family/notices')), enabled });
