import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { View } from 'react-native';

import { Part, Words } from '@/components/club/controls';
import { KeptNotice, Loading, Quiet, Screen, Trouble } from '@/components/club/Screen';
import { Stage } from '@/components/club/Stage';
import { apiPost } from '@/lib/api/client';
import { queryClient, useFamilyNotices } from '@/lib/api/queries';
import { useWho } from '@/lib/auth/SessionProvider';
import { appNow } from '@/lib/demo';
import { agoName, hourOf } from '@/lib/club/family-words';
import { useClub } from '@/lib/ui/theme';

/** What the club has told this family. Leaving the screen is having read it. */
export default function NoticesScreen() {
  const club = useClub();
  const { userId } = useWho();
  const read = useFamilyNotices(userId);
  const { data } = read;
  const retry = () => void read.refetch();
  const unread = data?.keptAt
    ? []
    : (data?.academies.flatMap(({ notices }) => notices).filter(({ readAt }) => !readAt) ?? []);
  const ids = unread.map(({ id }) => id).join(',');

  useFocusEffect(
    useCallback(
      () => () => {
        if (!ids) return;
        // On the way out: while she reads, the new ones still look new.
        void apiPost('family/notices/read', { noticeIds: ids.split(',').slice(0, 50) })
          .then(() =>
            Promise.all([
              queryClient.invalidateQueries({ queryKey: ['family-notices'] }),
              queryClient.invalidateQueries({ queryKey: ['family'] }),
            ])
          )
          .catch(() => undefined);
      },
      [ids]
    )
  );

  if (!data) {
    return (
      <Screen onRefresh={retry}>{read.isError ? <Trouble error={read.error} onRetry={retry} /> : <Loading />}</Screen>
    );
  }
  const now = appNow();
  const any = data.academies.some(({ notices }) => notices.length);
  return (
    <Screen onRefresh={retry} refreshing={read.isRefetching}>
      <Stage
        of="avisos"
        title={
          unread.length
            ? unread.length === 1
              ? 'Tienes un aviso nuevo'
              : `Tienes ${unread.length} avisos nuevos`
            : 'Avisos del club'
        }
      />
      <KeptNotice at={data.keptAt} />
      {any ? null : <Quiet text="Cuando el club cambie una clase o tenga algo que decirte, lo verás aquí." />}
      {data.academies.map(({ organizationId, organizationName, timezone, notices }) => {
        const list = (
          <View style={{ gap: 10 }}>
            {notices.map(({ id, title, body, createdAt, readAt }) => (
              <View
                key={id}
                accessible
                style={{
                  gap: 5,
                  borderRadius: 22,
                  borderCurve: 'continuous',
                  borderWidth: 2,
                  borderColor: readAt ? club.line : club.go,
                  padding: 17,
                }}
              >
                <Words weight="semi" size={18}>
                  {title}
                </Words>
                <Words>{body}</Words>
                <Words size={15} tone={readAt ? 'soft' : 'go'} weight={readAt ? 'text' : 'semi'}>
                  {readAt ? '' : 'Nuevo. '}
                  {agoName(createdAt, timezone, now)}, {hourOf(createdAt, timezone)}
                </Words>
              </View>
            ))}
          </View>
        );
        if (!notices.length) return null;
        return data.academies.length > 1 ? (
          <Part key={organizationId} title={organizationName}>
            {list}
          </Part>
        ) : (
          <View key={organizationId}>{list}</View>
        );
      })}
    </Screen>
  );
}
