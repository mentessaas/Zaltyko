import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { ClassBlock } from '@/components/club/ClassBlock';
import { Words } from '@/components/club/controls';
import { Icon } from '@/components/club/Icon';
import { SitePicker } from '@/components/club/SitePicker';
import { KeptNotice, Loading, Quiet, Screen, Title, Trouble } from '@/components/club/Screen';
import { useWeek } from '@/lib/api/queries';
import { useCurrentClub, useSession, useWho } from '@/lib/auth/SessionProvider';
import { appNow } from '@/lib/demo';
import { addDays, startOfWeek, todayIn } from '@/lib/club/calendar';
import { clock } from '@/lib/club/day';
import {
  classFlag,
  capital,
  dayNumber,
  fullDay,
  isOver,
  placeDay,
  WEEKDAYS,
  weekSpan,
  weekTitle,
  whoGives,
} from '@/lib/club/week';
import { useClub } from '@/lib/ui/theme';

/** Horario: the week, one day at a time. A class opens in Hoy, with its list. */
export default function WeekScreen() {
  const club = useClub();
  const router = useRouter();
  const { userId } = useWho();
  const seat = useCurrentClub();
  const { siteId } = useSession();
  const [date, setDate] = useState<string>();
  const [picked, setPicked] = useState<string>();
  const week = useWeek(userId, seat.organizationId, siteId, date);
  const { data } = week;
  const retry = () => void week.refetch();
  const now = appNow();
  // The arrows work also when this week could not be read.
  const today = data?.today ?? todayIn(seat.sites[0]?.timezone ?? 'Europe/Madrid', now);
  const from = data?.from ?? startOfWeek(date ?? today);
  const days = Array.from({ length: 7 }, (_, index) => addDays(from, index));
  const day = picked && days.includes(picked) ? picked : days.includes(today) ? today : from;
  const classes = placeDay(data?.classes ?? [], day);
  const move = (weeks: number) => {
    setPicked(undefined);
    setDate(addDays(from, weeks * 7));
  };
  const arrow = (weeks: number, label: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => move(weeks)}
      style={({ pressed }) => ({
        width: 48,
        height: 48,
        borderRadius: 24,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? club.fill2 : club.fill,
      })}
    >
      <Icon name={weeks < 0 ? 'izquierda' : 'derecha'} color={club.ink} />
    </Pressable>
  );

  return (
    <Screen onRefresh={retry} refreshing={week.isRefetching && !week.isPlaceholderData}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Title detail={weekSpan(from)}>{weekTitle(from, today)}</Title>
        </View>
        {arrow(-1, 'La semana anterior')}
        {arrow(1, 'La semana siguiente')}
      </View>
      <SitePicker />
      {data ? (
        <>
          <KeptNotice at={data.keptAt} />
          <View style={{ flexDirection: 'row', gap: 5, opacity: week.isPlaceholderData ? 0.5 : 1 }}>
            {days.map((one, index) => {
              const count = placeDay(data.classes, one).filter(({ item }) => !item.cancelled).length;
              const on = one === day;
              return (
                <Pressable
                  key={one}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${fullDay(one)}, ${count === 1 ? '1 clase' : `${count} clases`}`}
                  onPress={() => setPicked(one)}
                  style={({ pressed }) => ({
                    flex: 1,
                    minHeight: 74,
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 1,
                    borderRadius: 16,
                    borderCurve: 'continuous',
                    borderWidth: 2,
                    borderColor: one === today && !on ? club.ink : 'transparent',
                    backgroundColor: on ? club.ink : pressed ? club.fill2 : club.fill,
                  })}
                >
                  <Words
                    size={14}
                    weight="semi"
                    maxFontSizeMultiplier={1.15}
                    style={{ color: on ? club.bg : club.soft }}
                  >
                    {capital(WEEKDAYS[index] ?? '').slice(0, 3)}
                  </Words>
                  <Words
                    size={19}
                    weight="display"
                    maxFontSizeMultiplier={1.2}
                    style={{ color: on ? club.bg : club.ink }}
                  >
                    {dayNumber(one)}
                  </Words>
                  <View style={{ flexDirection: 'row', gap: 3, height: 6 }}>
                    {Array.from({ length: Math.min(count, 4) }, (_, dot) => (
                      <View
                        key={dot}
                        style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: on ? club.bg : club.soft }}
                      />
                    ))}
                  </View>
                </Pressable>
              );
            })}
          </View>
          <View style={{ gap: 4 }}>
            <Words accessibilityRole="header" size={24} weight="display" style={{ marginBottom: 8 }}>
              {day === today ? 'Hoy' : fullDay(day)}
            </Words>
            {classes.length ? (
              classes.map(({ item }) => {
                const flag = classFlag(item, now);
                const who = whoGives(item);
                return (
                  <ClassBlock
                    key={item.id}
                    look={item.look}
                    hour={clock(item.startsAt, item.timezone)}
                    name={item.name}
                    flag={flag || undefined}
                    detail={[
                      who,
                      seat.sites.length > 1 ? item.locationName : '',
                      `${item.gymnasts} ${item.gymnasts === 1 ? 'gimnasta' : 'gimnastas'}`,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                    worn={item.cancelled || (isOver(item, now) && !flag)}
                    onPress={() =>
                      router.navigate({ pathname: '/hoy', params: { sessionId: item.id, at: String(Date.now()) } })
                    }
                  />
                );
              })
            ) : (
              <Quiet text={day === today ? 'Hoy no hay clases.' : 'Ese día no hay clases.'} />
            )}
          </View>
        </>
      ) : week.isError ? (
        <Trouble error={week.error} onRetry={retry} />
      ) : (
        <Loading />
      )}
    </Screen>
  );
}
