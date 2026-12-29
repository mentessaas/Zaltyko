import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Button, Dots, Line, Part, Words } from '@/components/club/controls';
import { Cloth, Leotard } from '@/components/club/Leotard';
import { KeptNotice, Loading, Quiet, Screen, Title, Trouble } from '@/components/club/Screen';
import { webUrl } from '@/lib/api/client';
import { useFamilyHome } from '@/lib/api/queries';
import type { Read } from '@/lib/api/kept';
import { useWho } from '@/lib/auth/SessionProvider';
import { appNow } from '@/lib/demo';
import type { FamilyHome, FamilyLevel } from '@/lib/club/contracts';
import { joinNames, money, scheduleText } from '@/lib/club/facts';
import {
  agoName,
  dayName,
  dayOf,
  feeName,
  firstName,
  headline,
  hourOf,
  isLate,
  nextDays,
  shortDay,
  totals,
} from '@/lib/club/family-words';
import { capital } from '@/lib/club/week';
import { PAPER, useClub } from '@/lib/ui/theme';

/** The words of the club, where a coach marks "Avisó". */
const CAME = { present: 'Vino', late: 'Llegó tarde', excused: 'Avisó', absent: 'Faltó' } as const;
/** A level is news for this long. */
const NEWS = 14 * 86_400_000;
const PARTS = { fees: 'las cuotas', notices: 'los avisos', skills: 'los niveles' } as const;

/** The home of a family: how one of its gymnasts is today. */
export default function FamilyScreen() {
  const { userId, session } = useWho();
  const hers = session.family?.academies.flatMap(({ athletes }) => athletes.map((one) => one.athleteId)) ?? [];
  const [chosen, setChosen] = useState<string>();
  // One who has left the club gives way to the other.
  const athleteId = chosen && hers.includes(chosen) ? chosen : hers[0];
  if (!athleteId) {
    return (
      <Screen>
        <Title>Tu familia</Title>
        <Quiet text="Esta cuenta solo ve las cuotas. Si también quieres ver a tu gimnasta, dilo en el club." />
      </Screen>
    );
  }
  return <Kid key={athleteId} userId={userId} athleteId={athleteId} onChoose={setChosen} />;
}

function Kid({ userId, athleteId, onChoose }: { userId: string; athleteId: string; onChoose: (id: string) => void }) {
  const read = useFamilyHome(userId, athleteId);
  const retry = () => void read.refetch();
  return (
    <Screen onRefresh={retry} refreshing={read.isRefetching}>
      {read.data ? (
        <Home home={read.data} onChoose={onChoose} />
      ) : read.isError ? (
        <Trouble error={read.error} onRetry={retry} />
      ) : (
        <Loading />
      )}
    </Screen>
  );
}

function Home({ home, onChoose }: { home: Read<FamilyHome>; onChoose: (id: string) => void }) {
  const club = useClub();
  const router = useRouter();
  const now = appNow();
  const { kids, overview, look, groupName, fees, feeOwners, notices, skills, timezone, missing } = home;
  const { athlete, classes, upcomingSessions } = overview;
  // A coach can write down a notice for a class still to come: that is not attendance yet.
  const attendance = overview.attendance.filter(({ sessionStartsAt }) => new Date(sessionStartsAt) <= now);
  const name = firstName(athlete.displayName);
  const { title, detail } = headline(overview, groupName, now);
  const severalClubs = new Set(kids.map(({ academyName }) => academyName)).size > 1;
  const passed = (skills?.templates ?? [])
    .flatMap(({ levels }) => levels.flatMap((level) => level.passed ?? []))
    .filter(({ passedOn }) => now.getTime() - Date.parse(`${passedOn}T12:00:00Z`) < NEWS)
    .sort((one, other) => other.passedOn.localeCompare(one.passedOn))[0];
  const last = attendance.slice(0, 8);
  const late = last.filter(({ status }) => status === 'late').length;
  const came = last.filter(({ status }) => status === 'present').length + late;
  const usual = scheduleText(
    classes
      .filter(({ status }) => status !== 'paused')
      .flatMap(({ weekdays }) =>
        weekdays.map(({ isoWeekday, startsAtLocal, endsAtLocal }) => ({
          weekday: isoWeekday,
          startsAt: startsAtLocal.slice(0, 5),
          endsAt: endsAtLocal.slice(0, 5),
        }))
      )
  );
  const cancelled = upcomingSessions
    .filter(({ status, endsAt }) => status === 'cancelled' && new Date(endsAt) > now)
    .slice(0, 4);
  // The oldest one first: it is the one to pay before the others.
  const open = (fees?.fees.filter(({ pendingCents }) => pendingCents > 0) ?? []).reverse();
  const diploma = (id: string) =>
    void WebBrowser.openBrowserAsync(webUrl(`/familia/gimnastas/${athlete.athleteId}/diplomas/${id}`));

  return (
    <>
      <KeptNotice at={home.keptAt} />
      <Cloth look={look} style={{ gap: 18, borderRadius: 28, padding: 18 }}>
        {kids.length > 1 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {kids.map((kid) => {
              const on = kid.athleteId === athlete.athleteId;
              return (
                <Pressable
                  key={kid.athleteId}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => onChoose(kid.athleteId)}
                  style={{
                    minHeight: 46,
                    justifyContent: 'center',
                    borderRadius: 14,
                    paddingHorizontal: 16,
                    backgroundColor: on ? PAPER : '#0a062033',
                  }}
                >
                  <Words weight="semi" style={{ color: on ? '#161a3a' : PAPER }}>
                    {firstName(kid.name)}
                    {severalClubs ? `, ${kid.academyName}` : ''}
                  </Words>
                </Pressable>
              );
            })}
          </View>
        ) : null}
        <View
          style={{
            alignSelf: 'flex-start',
            borderRadius: 23,
            borderCurve: 'continuous',
            paddingHorizontal: 15,
            paddingVertical: 13,
            backgroundColor: PAPER,
          }}
        >
          <Leotard look={look} name={athlete.displayName} width={78} />
        </View>
        <View style={{ gap: 8 }}>
          <Words accessibilityRole="header" weight="heavy" size={35} tone="paper">
            {title}
          </Words>
          <Words size={18} tone="paper">
            {detail}
          </Words>
        </View>
      </Cloth>

      {missing.length ? (
        <Quiet text={`Ahora mismo no podemos enseñarte ${joinNames(missing.map((part) => PARTS[part]))}.`} />
      ) : null}

      <Part title="Sus próximos días">
        <View style={{ flexDirection: 'row', gap: 5 }}>
          {nextDays(upcomingSessions, timezone, now).map((day) => {
            const trains = day.sessions.some((session) => !session.cancelled);
            return (
              <View
                key={day.day}
                accessible
                accessibilityLabel={`${day.name} ${day.number}: ${
                  day.sessions.map((session) => `${session.hour}${session.cancelled ? ' cancelada' : ''}`).join(', ') ||
                  'no entrena'
                }`}
                style={{
                  flex: 1,
                  minHeight: 90,
                  alignItems: 'center',
                  gap: 2,
                  borderRadius: 15,
                  borderCurve: 'continuous',
                  borderWidth: 2,
                  borderColor: day.today ? club.ink : 'transparent',
                  paddingVertical: 9,
                  backgroundColor: trains ? look.color.base : club.fill,
                }}
              >
                <Words
                  size={14}
                  weight="semi"
                  maxFontSizeMultiplier={1.1}
                  style={{ color: trains ? PAPER : club.soft }}
                >
                  {capital(day.name)}
                </Words>
                <Words
                  size={19}
                  weight="display"
                  maxFontSizeMultiplier={1.2}
                  style={{ color: trains ? PAPER : club.ink }}
                >
                  {day.number}
                </Words>
                {day.sessions.map((session) => (
                  <Words
                    key={session.id}
                    size={14}
                    weight="bold"
                    numberOfLines={1}
                    maxFontSizeMultiplier={1}
                    style={{
                      color: trains ? PAPER : club.ink,
                      textDecorationLine: session.cancelled ? 'line-through' : 'none',
                    }}
                  >
                    {session.hour}
                  </Words>
                ))}
              </View>
            );
          })}
        </View>
        {usual ? <Words tone="soft">Su horario de siempre: {usual.toLowerCase()}.</Words> : null}
        {cancelled.map((session) => (
          <Words key={session.sessionId} weight="semi">
            El {dayName(dayOf(session.startsAt, session.timezone))} no hay clase de las{' '}
            {hourOf(session.startsAt, session.timezone)}
          </Words>
        ))}
      </Part>

      {passed ? (
        <View
          style={{
            gap: 12,
            borderRadius: 24,
            borderCurve: 'continuous',
            padding: 18,
            backgroundColor: look.color.light,
          }}
        >
          <View>
            <Words weight="display" size={24} style={{ color: '#161a3a' }}>
              {name} ha superado {passed.levelName}
            </Words>
            <Words style={{ color: '#161a3a' }}>El {dayName(passed.passedOn)}</Words>
          </View>
          <Button tone="onGroup" title="Ver su diploma" onPress={() => diploma(passed.id)} />
        </View>
      ) : null}

      {fees && open.length ? (
        <Part title={kids.length > 1 ? 'Cuotas de la familia' : 'Cuotas'}>
          <Words weight="display" size={36}>
            {totals(open)
              .map(({ currency, cents }) => money(cents, currency))
              .join(' y ')}
          </Words>
          <View style={{ gap: 3 }}>
            {open.slice(0, 4).map((fee) => {
              const overdue = isLate(fee, fees.timezone, now);
              const owners = feeOwners[fee.invoiceId] ?? [];
              return (
                <Words key={fee.invoiceId} weight={overdue ? 'semi' : 'text'} tone={overdue ? 'due' : 'soft'}>
                  {feeName(fee, now)}
                  {owners.length ? ` de ${joinNames(owners.map(firstName))}` : ''}, {overdue ? 'venció' : 'hasta'} el{' '}
                  {shortDay(dayOf(fee.dueAt, fees.timezone), now)}
                </Words>
              );
            })}
          </View>
          <Button tone="soft" title="Ver las cuotas" onPress={() => router.navigate('/cuotas')} />
        </Part>
      ) : null}

      {notices.length ? (
        <Part title="Avisos del club">
          <View style={{ gap: 16 }}>
            {notices.slice(0, 2).map((notice) => (
              <View key={notice.id}>
                <Words weight="semi" size={17}>
                  {notice.title}
                </Words>
                <Words numberOfLines={3}>{notice.body}</Words>
                <Words tone="soft">
                  {notice.readAt ? '' : 'Nuevo. '}
                  {agoName(notice.createdAt, timezone, now)}
                </Words>
              </View>
            ))}
          </View>
          <Button tone="soft" title="Ver los avisos" onPress={() => router.navigate('/avisos')} />
        </Part>
      ) : null}

      <Part title="Asistencia">
        {last.length ? (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
              <Dots marks={last.map(({ status }) => status).reverse()} />
              <Words>
                Ha venido a {came} de {last.length}
                {late ? `, ${late === 1 ? 'una vez' : `${late} veces`} tarde` : ''}
              </Words>
            </View>
            <View>
              {attendance.slice(0, 5).map((entry) => (
                <Line key={entry.recordId}>
                  <Words style={{ flex: 1 }}>{capital(dayName(dayOf(entry.sessionStartsAt, entry.timezone)))}</Words>
                  <Words
                    weight={entry.status === 'absent' ? 'semi' : 'text'}
                    tone={entry.status === 'absent' ? 'due' : 'soft'}
                  >
                    {CAME[entry.status]}
                  </Words>
                </Line>
              ))}
            </View>
          </>
        ) : (
          <Words tone="soft">Todavía no se ha pasado lista en ninguna de sus clases.</Words>
        )}
      </Part>

      {skills?.templates.length ? (
        <Part title="Niveles">
          {skills.templates.map(({ template, levels, finished }) => {
            const current = levels.find((level) => level.current);
            return (
              <View key={template.id} style={{ gap: 10 }}>
                {skills.templates.length > 1 ? (
                  <Words weight="display" size={18}>
                    {template.name}
                  </Words>
                ) : null}
                {current ? (
                  <Level level={current} />
                ) : (
                  <Words>{finished ? 'Ha superado todos los niveles.' : 'Todavía no trabaja ningún nivel.'}</Words>
                )}
              </View>
            );
          })}
        </Part>
      ) : null}
      <Words size={15} tone="soft">
        Aquí ves lo que ha pasado desde el {shortDay(athlete.visibleSince, now)}.
      </Words>
    </>
  );
}

function Level({ level }: { level: FamilyLevel }) {
  const club = useClub();
  const got = level.elements.filter(({ state }) => state.status === 'achieved').length;
  return (
    <>
      <Words>
        Trabaja en {level.name}. {got ? `Ya domina ${got} de ${level.elements.length}.` : ''}
      </Words>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {level.elements.map(({ id, name, state: { status } }) => (
          <View
            key={id}
            accessible
            accessibilityLabel={`${name}: ${status === 'achieved' ? 'lo domina' : status === 'in_progress' ? 'lo está aprendiendo' : 'todavía no'}`}
            style={{
              borderRadius: 13,
              borderWidth: 2,
              borderColor: status === 'not_started' ? club.fill : club.ink,
              paddingHorizontal: 12,
              paddingVertical: 6,
              backgroundColor: status === 'achieved' ? club.ink : status === 'not_started' ? club.fill : 'transparent',
            }}
          >
            <Words size={15} weight="semi" style={{ color: status === 'achieved' ? club.bg : club.ink }}>
              {name}
            </Words>
          </View>
        ))}
      </View>
      <Words size={15} tone="soft">
        Relleno, lo que ya domina. Con borde, lo que está aprendiendo.
      </Words>
    </>
  );
}
