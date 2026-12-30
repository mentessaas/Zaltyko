import { useLocalSearchParams, useRouter } from 'expo-router';
import { useDeferredValue, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Dots, Words } from '@/components/club/controls';
import { Icon } from '@/components/club/Icon';
import { Leotard } from '@/components/club/Leotard';
import { Edges, Loading, Quiet, Title, TopBar, Trouble } from '@/components/club/Screen';
import { StartCard } from '@/components/club/StartCard';
import { SitePicker } from '@/components/club/SitePicker';
import { TAB_BAR } from '@/components/club/TabBar';
import { useGymnasts } from '@/lib/api/queries';
import { useCurrentClub, useSession } from '@/lib/auth/SessionProvider';
import type { Leotard as Look } from '@/lib/club-design';
import type { AthleteListItem } from '@/lib/club/contracts';
import { joinNames, lastMarks, money } from '@/lib/club/facts';
import { font, PAPER, useClub } from '@/lib/ui/theme';

/** Gimnastas: find anybody by her name or by her family's, or by group. */
export default function GymnastsScreen() {
  const club = useClub();
  const router = useRouter();
  const seat = useCurrentClub();
  const { siteId } = useSession();
  const { top, bottom } = useSafeAreaInsets();
  const [text, setText] = useState('');
  // From the club: straight to that group.
  const { groupId: asked, at } = useLocalSearchParams<{ groupId?: string; at?: string }>();
  const [groupId, setGroupId] = useState(asked);
  const [answered, setAnswered] = useState(at);
  if (at !== answered) {
    setAnswered(at);
    setGroupId(asked);
    setText('');
  }
  const q = useDeferredValue(text.trim());
  const list = useGymnasts({
    organizationId: seat.organizationId,
    locationId: siteId,
    q,
    groupId,
  });
  const { data } = list;
  const looks = new Map<string, Look>(
    (data?.groups ?? []).flatMap(({ groupId: id, look }) => (look ? [[id, look] as const] : []))
  );
  const menu = Math.max(bottom, 10) + TAB_BAR;
  // The same people as `canSetUp` on the server; with a site chosen, the others may have gymnasts.
  const bringsThemIn = ['owner', 'admin'].includes(seat.role) && seat.wholeClub && !siteId;

  const chip = (id: string | undefined, name: string, count?: number, look?: Look) => {
    const on = groupId === id;
    return (
      <Pressable
        key={id ?? 'all'}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        accessibilityLabel={count === undefined ? name : `${name}, ${count}`}
        onPress={() => setGroupId(id)}
        style={({ pressed }) => ({
          minHeight: 48,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          borderRadius: 15,
          borderCurve: 'continuous',
          paddingLeft: look ? 9 : 16,
          paddingRight: 16,
          backgroundColor: on ? (look?.color.base ?? club.ink) : pressed ? club.fill2 : club.fill,
        })}
      >
        {look ? (
          <View style={{ borderRadius: 9, padding: 2, backgroundColor: on ? PAPER : 'transparent' }}>
            <Leotard look={look} width={25} />
          </View>
        ) : null}
        <Words weight="semi" style={{ color: on ? (look ? PAPER : club.bg) : club.ink }}>
          {name}
        </Words>
        {count === undefined ? null : (
          <Words size={14} style={{ color: on ? (look ? PAPER : club.bg) : club.soft }}>
            {count}
          </Words>
        )}
      </Pressable>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: club.bg }}>
      <FlatList
        style={{ flex: 1 }}
        data={data?.items ?? []}
        keyExtractor={({ athleteId }) => athleteId}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingTop: top + 4, paddingHorizontal: 16, paddingBottom: menu + 24 }}
        scrollIndicatorInsets={{ bottom: menu }}
        refreshControl={
          <RefreshControl
            refreshing={list.isRefetching && !list.isPlaceholderData}
            onRefresh={() => void list.refetch()}
            tintColor={club.soft}
          />
        }
        ListHeaderComponent={
          <View style={{ gap: 18, paddingBottom: 12 }}>
            <TopBar />
            <View style={{ marginTop: 12 }}>
              <Title>
                {data
                  ? titleOf(
                      data.total,
                      q,
                      groupId ? data.groups.find((group) => group.groupId === groupId)?.name : undefined
                    )
                  : 'Gimnastas'}
              </Title>
            </View>
            <SitePicker />
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                borderRadius: 16,
                borderCurve: 'continuous',
                paddingLeft: 14,
                backgroundColor: club.fill,
              }}
            >
              <Icon name="buscar" color={club.soft} />
              <TextInput
                key={at}
                onChangeText={setText}
                accessibilityLabel="Buscar una gimnasta"
                placeholder={seat.sections.club ? 'Su nombre o el de su familia' : 'Su nombre'}
                placeholderTextColor={club.soft}
                autoCorrect={false}
                clearButtonMode="while-editing"
                returnKeyType="search"
                maxFontSizeMultiplier={1.5}
                style={{
                  flex: 1,
                  minHeight: 52,
                  paddingHorizontal: 10,
                  fontFamily: font.text,
                  fontSize: 17,
                  color: club.ink,
                }}
              />
            </View>
            {data?.groups.length ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginHorizontal: -16 }}
                contentContainerStyle={{ gap: 7, paddingHorizontal: 16 }}
              >
                {chip(undefined, 'Todas')}
                {data.groups.map((group) =>
                  chip(group.groupId, group.name, group.memberCount, group.look ?? undefined)
                )}
                {data.withoutGroup ? chip('none', 'Sin grupo', data.withoutGroup) : null}
              </ScrollView>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          list.isError ? (
            <Trouble error={list.error} onRetry={() => void list.refetch()} />
          ) : !data ? (
            <Loading />
          ) : bringsThemIn && !q && !groupId ? (
            <StartCard step="lista" organizationId={seat.organizationId} onBack={() => void list.refetch()} />
          ) : (
            <Quiet text={q ? `No hay nadie que se llame «${q}».` : 'Todavía no hay gimnastas aquí.'} />
          )
        }
        renderItem={({ item }) => (
          <Row
            item={item}
            look={item.groups.map(({ groupId: id }) => looks.get(id)).find(Boolean)}
            onPress={() => router.push({ pathname: '/gimnastas/[athleteId]', params: { athleteId: item.athleteId } })}
          />
        )}
        ListFooterComponent={
          data && data.total > data.items.length ? (
            <Words tone="soft" style={{ paddingTop: 16 }}>
              Ves las {data.items.length} primeras de {data.total}. Escribe un nombre para encontrar a otra.
            </Words>
          ) : null
        }
      />
      <Edges />
    </View>
  );
}

function titleOf(total: number, q: string, group?: string) {
  const count = `${total} ${total === 1 ? 'gimnasta' : 'gimnastas'}`;
  if (q) return total ? `${count} con ese nombre` : 'Nadie con ese nombre';
  return group ? `${count} en ${group}` : count;
}

function Row({ item, look, onPress }: { item: AthleteListItem; look?: Look; onPress: () => void }) {
  const club = useClub();
  const groups = item.groups.map(({ name }) => name);
  const owes = item.overdue?.map(({ cents, currency }) => money(cents, currency)).join(' y ');
  const marks = lastMarks(item.recentAttendance);
  const came = marks.filter((mark) => mark === 'present' || mark === 'late').length;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[
        item.name,
        groups.length ? joinNames(groups) : 'sin grupo',
        marks.length ? `ha venido a ${came} de ${marks.length}` : '',
        owes ? `debe ${owes}` : '',
      ]
        .filter(Boolean)
        .join(', ')}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 72,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        borderTopWidth: 1,
        borderColor: club.line,
        paddingVertical: 10,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      {look ? (
        <Leotard look={look} name={item.name} width={42} />
      ) : (
        <View
          style={{
            width: 42,
            height: 46,
            borderRadius: 14,
            borderWidth: 2,
            borderStyle: 'dashed',
            borderColor: club.soft,
          }}
        />
      )}
      <View style={{ flex: 1, gap: 1 }}>
        <Words weight="semi" size={17}>
          {item.name}
        </Words>
        <Words size={15} tone="soft" numberOfLines={1}>
          {groups.length ? joinNames(groups) : 'Sin grupo'}
        </Words>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 4 }}>
        {/* One or two alone do not say anything yet. */}
        {marks.length > 2 ? <Dots marks={marks} /> : null}
        {owes ? (
          <Words size={15} weight="bold" tone="due">
            Debe {owes}
          </Words>
        ) : null}
      </View>
    </Pressable>
  );
}
