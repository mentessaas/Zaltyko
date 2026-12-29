import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/auth/supabase', () => ({
  API_BASE: 'https://zaltyko.test',
  supabase: {
    auth: {
      getSession: () => Promise.reject(new Error('the sample club asks nobody who she is')),
    },
  },
}));

import { apiGet, apiPost, ApiError, webUrl } from '@/lib/api/client';
import type { AppSession, FamilyHome, Today, Week } from '@/lib/club/contracts';

import { appNow, setSample } from '.';

afterEach(() => {
  setSample(false);
  vi.unstubAllGlobals();
});

describe('the sample club', () => {
  it('answers every screen without asking the network', async () => {
    const network = vi.fn();
    vi.stubGlobal('fetch', network);
    setSample(true);
    const { clubs, family } = await apiGet<AppSession>('app/session');
    const organizationId = clubs[0]!.organizationId;
    const day = await apiGet<Today>('app/today', { organizationId });
    // There is always a class on the floor, whoever comes and whenever.
    const now = appNow().getTime();
    const live = day.classes.find(({ startsAt, endsAt }) => Date.parse(startsAt) <= now && Date.parse(endsAt) > now)!;
    expect(live.gymnasts.length).toBeGreaterThan(4);
    const next = await apiGet<Week>('app/week', {
      organizationId,
      date: '2027-01-05',
    });
    expect(next.from).toBe('2027-01-04');
    await apiGet('app/club', { organizationId });
    await apiGet(`owner/athletes/${live.gymnasts[0]!.athleteId}/record`, {
      organizationId,
    });
    await apiGet('owner/billing/pending-fees', { organizationId });
    const { athletes } = family!.academies[0]!;
    for (const { athleteId, name } of athletes) {
      const home = await apiGet<FamilyHome>('app/family', { athleteId });
      expect(home.overview.athlete.displayName).toBe(name);
    }
    await apiGet('app/family/fees');
    await apiGet('app/family/notices');
    const { results } = await apiPost<{ results: { outcome: string }[] }>('owner/attendance/sync', {
      entries: live.gymnasts.map(({ id }) => ({ enrollmentId: id })),
    });
    expect(results.every(({ outcome }) => outcome === 'applied')).toBe(true);
    expect(network).not.toHaveBeenCalled();
  });

  it('says no in words to what it does not have', async () => {
    setSample(true);
    await expect(apiGet('something/else')).rejects.toThrow(ApiError);
  });

  it('opens the public demo and never the panel', () => {
    expect(webUrl('/owner/club?x=1')).toBe('https://zaltyko.test/owner/club?x=1');
    setSample(true);
    expect(webUrl('/owner/club?x=1')).toBe('https://zaltyko.test/demo');
    expect(webUrl('/ayuda')).toBe('https://zaltyko.test/ayuda');
  });
});
