import { Stack, useLocalSearchParams } from 'expo-router';
import { Linking, View } from 'react-native';

import { Button, Dots, Line, Part, Words } from '@/components/club/controls';
import { Cloth, Leotard } from '@/components/club/Leotard';
import { Loading, Quiet, Screen, Trouble } from '@/components/club/Screen';
import { useRecord } from '@/lib/api/queries';
import { useCurrentClub, useSession } from '@/lib/auth/SessionProvider';
import { LEOTARD_COLORS, LEOTARD_CUTS, type Leotard as Look } from '@/lib/club-design';
import type { AthleteRecord } from '@/lib/club/contracts';
import { ageOf, joinNames, longDay, money, owedBy, scheduleText, whatsappHref } from '@/lib/club/facts';
import { PAPER } from '@/lib/ui/theme';

/** In no group yet: she still has something to wear. */
const PLAIN: Look = { color: LEOTARD_COLORS[7], cut: LEOTARD_CUTS[5], shape: 'leotard' };
const CAME = { present: 'Vino', late: 'Llegó tarde', excused: 'Avisó', absent: 'Faltó' } as const;

/** Everything of one gymnast. What each person may see is decided by the server. */
export default function RecordScreen() {
  const { athleteId } = useLocalSearchParams<{ athleteId: string }>();
  const seat = useCurrentClub();
  const { siteId } = useSession();
  const record = useRecord({
    organizationId: seat.organizationId,
    locationId: siteId,
    athleteId,
  });
  const { data } = record;
  const retry = () => void record.refetch();
  return (
    <Screen inner onRefresh={retry}>
      <Stack.Screen options={{ title: '' }} />
      {data ? (
        <Record record={data} />
      ) : record.isError ? (
        <Trouble error={record.error} onRetry={retry} />
      ) : (
        <Loading />
      )}
    </Screen>
  );
}

function Record({ record }: { record: AthleteRecord }) {
  const timezone = useCurrentClub().sites[0]?.timezone;
  const { athlete, groups, classes, attendance, family, fees, levels } = record;
  const look = groups.map((group) => group.look).find(Boolean) ?? PLAIN;
  const age = ageOf(athlete.dateOfBirth);
  const { counts } = attendance;
  const total = counts.present + counts.late + counts.excused + counts.absent;
  const debts = (fees?.items ?? []).flatMap((item) => {
    const { hers, family: rest } = owedBy(item, athlete.athleteId);
    return [
      ...(hers ? [{ key: `${item.familyId}-hers`, whose: 'Su cuota', ...hers }] : []),
      ...(rest
        ? [
            {
              key: `${item.familyId}-rest`,
              whose: rest.names.length ? `De ${joinNames(rest.names)}` : 'De su familia',
              ...rest,
            },
          ]
        : []),
    ];
  });
  const guardians = [
    ...new Map((family ?? []).flatMap((one) => one.guardians).map((one) => [one.guardianId, one])).values(),
  ];
  return (
    <>
      <Cloth look={look} style={{ flexDirection: 'row', alignItems: 'center', gap: 16, borderRadius: 28, padding: 18 }}>
        <View
          style={{
            borderRadius: 22,
            borderCurve: 'continuous',
            paddingHorizontal: 13,
            paddingVertical: 11,
            backgroundColor: PAPER,
          }}
        >
          <Leotard look={look} name={athlete.name} width={70} />
        </View>
        <View style={{ flex: 1, gap: 5 }}>
          <Words accessibilityRole="header" weight="display" size={29} tone="paper">
            {athlete.name}
          </Words>
          <Words size={17} tone="paper">
            {[age, groups.length ? joinNames(groups.map(({ name }) => name)) : 'Sin grupo'].filter(Boolean).join(', ')}
          </Words>
          {athlete.isActive ? null : (
            <Words weight="bold" tone="paper">
              Ya no está en el club
            </Words>
          )}
        </View>
      </Cloth>

      {guardians.length ? (
        <Part title="Su familia">
          <View style={{ gap: 18 }}>
            {guardians.map(({ guardianId, name, isPayer, phone, email }) => {
              const chat = phone ? whatsappHref(phone) : null;
              return (
                <View key={guardianId} style={{ gap: 9 }}>
                  <View>
                    <Words weight="semi" size={17}>
                      {name}
                    </Words>
                    <Words tone="soft">
                      {[isPayer ? 'Paga las cuotas' : '', phone ?? email ?? 'Sin teléfono'].filter(Boolean).join(', ')}
                    </Words>
                  </View>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {phone ? (
                      <Button
                        tone="soft"
                        title="Llamar"
                        label={`Llamar a ${name}`}
                        onPress={() => void Linking.openURL(`tel:${phone.replace(/[^\d+]/g, '')}`)}
                      />
                    ) : null}
                    {chat ? (
                      <Button
                        tone="soft"
                        title="WhatsApp"
                        label={`Escribir a ${name} por WhatsApp`}
                        onPress={() => void Linking.openURL(chat)}
                      />
                    ) : null}
                    {!phone && email ? (
                      <Button
                        tone="soft"
                        title="Escribir"
                        label={`Escribir a ${name}`}
                        onPress={() => void Linking.openURL(`mailto:${email}`)}
                      />
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        </Part>
      ) : null}

      {fees ? (
        <Part title="Cuotas">
          {debts.length ? (
            debts.map(({ key, whose, amount, overdue, since }, index) => (
              <Line key={key} first={!index}>
                <View style={{ flex: 1 }}>
                  <Words weight="semi" size={17}>
                    {whose}
                  </Words>
                  <Words tone={overdue ? 'due' : 'soft'}>
                    {overdue ? `Venció el ${longDay(since, timezone)}` : `Hasta el ${longDay(since, timezone)}`}
                  </Words>
                </View>
                <Words weight="display" size={24} tone={overdue ? 'due' : 'ink'}>
                  {amount}
                </Words>
              </Line>
            ))
          ) : (
            <Words>No debe nada.</Words>
          )}
        </Part>
      ) : null}

      <Part title="Entrena">
        {classes.length ? (
          classes.map(({ enrollmentId, name, status, schedule, fee }, index) => (
            <Line key={enrollmentId} first={!index}>
              <View style={{ flex: 1 }}>
                <Words weight="semi" size={17}>
                  {name}
                  {status === 'paused' ? ', en pausa' : status === 'trial' ? ', de prueba' : ''}
                </Words>
                <Words tone="soft">{scheduleText(schedule) ?? 'Todavía sin horario'}</Words>
              </View>
              {fee ? <Words weight="semi">{money(fee.amountCents, fee.currency)}</Words> : null}
            </Line>
          ))
        ) : (
          <Quiet text="Todavía no está en ninguna clase, así que no sale en ninguna lista." />
        )}
      </Part>

      <Part title="Asistencia">
        {total ? (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
              <Dots
                marks={attendance.recent
                  .slice(0, 8)
                  .map(({ status }) => status)
                  .reverse()}
              />
              <Words>
                Ha venido a {counts.present + counts.late} de {total} en 3 meses
              </Words>
            </View>
            <View>
              {attendance.recent.slice(0, 5).map(({ sessionId, startsAt, className, status }) => (
                <Line key={sessionId}>
                  <Words style={{ flex: 1 }}>
                    {longDay(startsAt, timezone)}, {className}
                  </Words>
                  <Words tone={status === 'absent' ? 'due' : 'soft'}>{CAME[status]}</Words>
                </Line>
              ))}
            </View>
          </>
        ) : (
          <Words tone="soft">Sin listas en los últimos 3 meses.</Words>
        )}
      </Part>

      {levels?.length ? (
        <Part title="Niveles">
          {levels.map(({ templateId, name, currentLevel, overallPercent, readyToPass, finished }, index) => (
            <Line key={templateId} first={!index}>
              <View style={{ flex: 1 }}>
                <Words weight="semi" size={17}>
                  {finished ? 'Ha superado todos los niveles' : (currentLevel ?? 'Todavía sin nivel')}
                </Words>
                <Words tone="soft">{readyToPass ? `${name}. Ya puede pasar de nivel.` : name}</Words>
              </View>
              <Words weight="display" size={22}>
                {Math.round(overallPercent)} %
              </Words>
            </Line>
          ))}
        </Part>
      ) : null}
    </>
  );
}
