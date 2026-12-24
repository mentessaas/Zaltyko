import { focusManager, QueryClient, useQuery } from '@tanstack/react-query';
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

import { ApiError, apiGet } from './client';
import { readKeeping } from './kept';

export const queryClient = new QueryClient({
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
  <T,>(before: T | undefined, query?: { queryKey: readonly unknown[] }) =>
    query?.queryKey.includes(organizationId) ? before : undefined;

/** The day of a club. `sessionId` brings a class of another day with it. */
export const useToday = (userId: string, organizationId: string, sessionId?: string) =>
  useQuery({
    queryKey: ['today', userId, organizationId, sessionId ?? null],
    queryFn: () =>
      readKeeping(`today:${userId}:${organizationId}:${sessionId ?? ''}`, () =>
        apiGet<Today>('app/today', { organizationId, sessionId })
      ),
    placeholderData: sameClub(organizationId),
  });

export const useWeek = (userId: string, organizationId: string, date?: string) =>
  useQuery({
    queryKey: ['week', userId, organizationId, date ?? null],
    queryFn: () => readKeeping(`week:${userId}:${organizationId}:${date ?? ''}`, () => apiGet<Week>('app/week', { organizationId, date })),
    placeholderData: sameClub(organizationId),
  });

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
  useQuery({
    queryKey: ['family', userId, athleteId],
    queryFn: () => readKeeping(`family:${userId}:${athleteId}`, () => apiGet<FamilyHome>('app/family', { athleteId })),
  });
export const useFamilyFees = (userId: string) =>
  useQuery({
    queryKey: ['family-fees', userId],
    queryFn: () => readKeeping(`family-fees:${userId}`, () => apiGet<FamilyFees>('app/family/fees')),
  });
export const useFamilyNotices = (userId: string) =>
  useQuery({
    queryKey: ['family-notices', userId],
    queryFn: () => readKeeping(`family-notices:${userId}`, () => apiGet<FamilyNotices>('app/family/notices')),
  });
