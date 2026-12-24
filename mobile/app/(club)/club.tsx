import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Pressable, View } from 'react-native';

import { Button, Line, Part, Words } from '@/components/club/controls';
import { Cloth, Leotard } from '@/components/club/Leotard';
import { Loading, Quiet, Screen, Title, Trouble } from '@/components/club/Screen';
import { webUrl } from '@/lib/api/client';
import { useClubHome } from '@/lib/api/queries';
import { useCurrentClub } from '@/lib/auth/SessionProvider';
import { joinNames } from '@/lib/club/facts';
import { PAPER } from '@/lib/ui/theme';

const ROLES: Record<string, string> = {
  owner: 'Dirección',
  admin: 'Administración',
  manager: 'Coordinación',
  coach: 'Entrena',
};

/** Club: its groups with their leotards, who works in it and its plan. It changes on the web. */
export default function ClubScreen() {
  const router = useRouter();
  const seat = useCurrentClub();
  const home = useClubHome(seat.organizationId);
  const { data } = home;
  const retry = () => void home.refetch();
  if (!data) {
    return (
      <Screen onRefresh={retry}>{home.isError ? <Trouble error={home.error} onRetry={retry} /> : <Loading />}</Screen>
    );
  }
  const names = new Map(data.groups.map(({ groupId, name }) => [groupId, name]));
  const web = webUrl(`/owner/club?${new URLSearchParams({ organizationId: seat.organizationId }).toString()}`);
  const count = data.groups.length;
  return (
    <Screen onRefresh={retry} refreshing={home.isRefetching}>
      <Title
        detail={
          data.plan
            ? `Plan ${data.plan.name}: ${data.plan.gymnasts}${data.plan.limit ? ` de ${data.plan.limit}` : ''} gimnastas`
            : undefined
        }
      >
        {count ? `${count} ${count === 1 ? 'grupo' : 'grupos'}` : 'Tu club'}
      </Title>
      {count ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9 }}>
          {data.groups.map(({ groupId, name, memberCount, look }) => (
            <Pressable
              key={groupId}
              accessibilityRole="button"
              accessibilityLabel={`${name}, ${memberCount} ${memberCount === 1 ? 'gimnasta' : 'gimnastas'}`}
              accessibilityHint="Abre sus gimnastas"
              onPress={() => router.navigate({ pathname: '/gimnastas', params: { groupId, at: String(Date.now()) } })}
              style={({ pressed }) => ({ flexGrow: 1, flexBasis: '47%', transform: [{ scale: pressed ? 0.98 : 1 }] })}
            >
              <Cloth
                look={look}
                style={{
                  flex: 1,
                  minHeight: 150,
                  justifyContent: 'space-between',
                  gap: 12,
                  borderRadius: 24,
                  padding: 14,
                }}
              >
                <View
                  style={{
                    alignSelf: 'flex-start',
                    borderRadius: 15,
                    borderCurve: 'continuous',
                    padding: 7,
                    backgroundColor: PAPER,
                  }}
                >
                  <Leotard look={look} width={38} />
                </View>
                <View>
                  <Words weight="display" size={21} tone="paper">
                    {name}
                  </Words>
                  <Words tone="paper">
                    {memberCount} {memberCount === 1 ? 'gimnasta' : 'gimnastas'}
                  </Words>
                </View>
              </Cloth>
            </Pressable>
          ))}
        </View>
      ) : (
        <Quiet text="Todavía no hay grupos. Se crean en la web, y aquí los verás con su maillot." />
      )}
      {data.team?.length ? (
        <Part title="Equipo">
          <View>
            {data.team.map(({ key, name, role, you, groupIds }, index) => {
              const groups = groupIds.flatMap((id) => names.get(id) ?? []);
              return (
                <Line key={key} first={!index}>
                  <View style={{ flex: 1 }}>
                    <Words weight="semi" size={17}>
                      {name ? `${name}${you ? ' (tú)' : ''}` : you ? 'Tú' : 'Sin nombre'}
                    </Words>
                    <Words tone="soft">
                      {[role ? (ROLES[role] ?? '') : 'Todavía sin cuenta', groups.length ? joinNames(groups) : '']
                        .filter(Boolean)
                        .join(', ')}
                    </Words>
                  </View>
                </Line>
              );
            })}
          </View>
        </Part>
      ) : null}
      <Quiet
        text="Los grupos, el equipo y el plan se cambian en la web."
        action={
          <Button tone="ink" title="Abrir mi club en la web" onPress={() => void WebBrowser.openBrowserAsync(web)} />
        }
      />
    </Screen>
  );
}
