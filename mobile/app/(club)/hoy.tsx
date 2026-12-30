import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { type ScrollView, View } from 'react-native';

import { ClassBlock } from '@/components/club/ClassBlock';
import { Button, Line, Part, useAnnounce, Words } from '@/components/club/controls';
import { Icon } from '@/components/club/Icon';
import { Cloth, Leotard } from '@/components/club/Leotard';
import { Landed, Notice, OtherReasons, Rack, SaveBar } from '@/components/club/RollCall';
import { Loading, Quiet, Screen, Title, Trouble } from '@/components/club/Screen';
import { StartCard } from '@/components/club/StartCard';
import { useToday } from '@/lib/api/queries';
import { type SaveNotice, useRollCalls } from '@/lib/attendance/use-roll-calls';
import { useCurrentClub, useWho } from '@/lib/auth/SessionProvider';
import { shortNames } from '@/lib/club-design';
import { appNow } from '@/lib/demo';
import type { AttendanceMark, ClubClass, ClubPending } from '@/lib/club/contracts';
import {
  cameIn,
  classDay,
  classState,
  classStatus,
  clock,
  dayTitle,
  firstToOpen,
  isFarAhead,
  longDate,
  minutesOfDay,
  missesList,
  nextAfter,
} from '@/lib/club/day';
import { joinNames, money } from '@/lib/club/facts';
import { planReminders } from '@/lib/reminders';
import { useClub } from '@/lib/ui/theme';

const NONE: ClubClass[] = [];

function noticeText(notice: SaveNotice | undefined): string | null {
  switch (notice?.kind) {
    case 'waiting':
      return notice.signedOut
        ? 'Tu sesión ha caducado. Vuelve a entrar y se enviará sola.'
        : 'Se enviará en cuanto abras Zaltyko con conexión.';
    case 'replaced':
      return 'Otra persona cambió esta lista mientras tanto. Hemos dejado lo último que se apuntó.';
    case 'noted':
      return 'Apuntado. El resto de la lista se pasa cuando empiece la clase.';
    case 'rejected':
      return `No se ha podido guardar ${notice.names.length > 3 ? 'la lista' : `a ${joinNames(notice.names)}`}. Vuelve a intentarlo.`;
    case 'error':
      return 'No se ha podido guardar la lista. Vuelve a pulsar «Guardar lista».';
    default:
      return null;
  }
}

/** Hoy: the class to work on, with its list, and the rest of the day. */
export default function TodayScreen() {
  const { userId } = useWho();
  const seat = useCurrentClub();
  const router = useRouter();
  const { sessionId: asked, at } = useLocalSearchParams<{ sessionId?: string; at?: string }>();
  const day = useToday(userId, seat.organizationId, asked);
  const { data, dataUpdatedAt, refetch } = day;
  const [now, setNow] = useState(appNow);
  const [chosen, setChosen] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [tapped, setTapped] = useState<string | null>(null);
  // From the schedule or from a reminder: that class, whatever was open here.
  const [answered, setAnswered] = useState(at);
  if (at !== answered) {
    setAnswered(at);
    setChosen(asked ?? null);
    setEditing(null);
    setTapped(null);
  }
  const scroller = useRef<ScrollView>(null);
  const refresh = useCallback(() => void refetch(), [refetch]);

  useEffect(() => {
    const timer = setInterval(() => setNow(appNow()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const calls = useRollCalls({ userId, organizationId: seat.organizationId, classes: data?.classes ?? NONE, refresh });
  useEffect(() => {
    // At each read and after each list, also the ones that wait on this phone.
    if (dataUpdatedAt) void planReminders(calls.classes.filter((item) => !item.ofOthers)).catch(() => undefined);
  }, [calls.classes, dataUpdatedAt]);
  const zone = data?.timezone ?? 'Europe/Madrid';
  // What the phone kept says "today" of the day it was read.
  const dated = (item: ClubClass) => ({ ...item, today: classDay(item, now) === 'Hoy' });
  const classes = calls.classes.map(dated);
  // A coach has her classes; those of the others stay below, for the day she stands in for one.
  const today = classes.filter((item) => item.today && !item.ofOthers);
  const others = classes.filter((item) => item.today && item.ofOthers);
  const current = classes.find(({ id }) => id === (chosen ?? asked)) ?? firstToOpen(today, now);
  const currentId = current?.id ?? null;

  // The class that opens by itself stays open while the clock moves on.
  if (currentId && !chosen && !asked) setChosen(currentId);

  const open = (item: ClubClass) => {
    setChosen(item.id);
    setEditing(null);
    setTapped(null);
    scroller.current?.scrollTo({ y: 0, animated: true });
  };

  if (!data) {
    return (
      <Screen onRefresh={refresh}>{day.isError ? <Trouble error={day.error} onRetry={refresh} /> : <Loading />}</Screen>
    );
  }

  const saved = current ? classState(current, now) === 'saved' : false;
  const taking = Boolean(current && !current.cancelled && current.gymnasts.length && (!saved || editing === currentId));
  const ahead = current ? isFarAhead(current, now) : false;
  const marks = current ? calls.marksOf(current) : {};
  const mark = (id: string, value: AttendanceMark) => {
    // What is being saved is not touched: it would be lost when the answer comes.
    if (!current || calls.isSaving(current.id)) return;
    setTapped(id);
    calls.mark(current.id, id, value);
  };
  const next = current && !current.ofOthers ? nextAfter(today, current, now) : undefined;
  // Not twice on the same screen: the open class, or the one that it offers after it.
  const missing = classes.find(
    (item) =>
      item.id === data.pending?.missingListId &&
      missesList(item, now) &&
      item.id !== currentId &&
      (taking || item.id !== next?.id)
  );

  return (
    <Screen
      scroller={scroller}
      onRefresh={refresh}
      refreshing={day.isRefetching && !day.isPlaceholderData}
      footer={
        current && taking ? (
          <SaveBar
            look={current.look}
            gymnasts={current.gymnasts}
            marks={marks}
            last={tapped}
            onMark={mark}
            saving={calls.isSaving(current.id)}
            saved={saved}
            startsAt={ahead && !saved ? clock(current.startsAt, current.timezone) : undefined}
            // A notice the server refused is still to be sent, though nobody has tapped anything since.
            unchanged={
              ahead && !saved && !calls.hasTaps(current.id) && calls.noticeOf(current)?.kind !== 'rejected'
            }
            notice={noticeText(calls.noticeOf(current))}
            onCancel={
              editing === current.id
                ? () => {
                    calls.forget(current.id);
                    setEditing(null);
                  }
                : undefined
            }
            onSave={() => {
              void calls.save(current, { onlyTapped: isFarAhead(current, appNow()) }).then((done) => {
                if (!done) return;
                // Once saved it is no longer the first to open: it stays here until somebody opens another.
                setChosen(current.id);
                setEditing(null);
                setTapped(null);
                scroller.current?.scrollTo({ y: 0, animated: true });
              });
            }}
          />
        ) : undefined
      }
    >
      <Title
        detail={
          data.keptAt
            ? 'Sin conexión. Puedes pasar lista igual: se guarda en este móvil.'
            : taking
              ? undefined
              : `${longDate(now, zone)}, ${clock(now.toISOString(), zone)}`
        }
      >
        {!today.length && others.length ? 'Hoy no tienes clases' : dayTitle(today, now)}
      </Title>
      {asked && !classes.some(({ id }) => id === asked) ? (
        <Quiet text={data.keptAt ? 'Sin conexión no podemos abrir esa clase.' : 'Esa clase ya no está disponible.'} />
      ) : null}

      {current ? (
        <Cloth key={current.id} look={current.look} style={{ borderRadius: 28, padding: 14, gap: 14 }}>
          <View style={{ paddingHorizontal: 4, gap: 5 }}>
            <Words accessibilityRole="header" weight="heavy" size={34} tone="paper">
              {current.name}
            </Words>
            <Words tone="paper">
              {[
                ...(current.today ? [] : [classDay(current, now)]),
                `${clock(current.startsAt, current.timezone)} a ${clock(current.endsAt, current.timezone)}`,
                current.place,
                ...(current.coachNames.length ? [`con ${joinNames(current.coachNames)}`] : []),
              ].join(', ')}
            </Words>
            {classIsLive(current, now) ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: current.look.color.light }} />
                <Words weight="bold" tone="paper">
                  En el tapiz ahora
                </Words>
              </View>
            ) : null}
          </View>
          {current.cancelled ? (
            <Words size={18} tone="paper">
              Esta clase está cancelada. No hay lista que pasar.
            </Words>
          ) : !current.gymnasts.length ? (
            <Words size={18} tone="paper">
              Todavía no hay gimnastas en esta clase.
            </Words>
          ) : taking ? (
            <>
              <Rack
                look={current.look}
                gymnasts={current.gymnasts}
                marks={marks}
                ahead={ahead && !saved}
                disabled={calls.isSaving(current.id)}
                tapped={tapped}
                onTap={mark}
              />
              <OtherReasons gymnasts={current.gymnasts} marks={marks} last={tapped} onMark={mark} />
            </>
          ) : (
            <Done
              item={current}
              now={now}
              notice={noticeText(calls.noticeOf(current))}
              waiting={calls.noticeOf(current)?.kind === 'waiting'}
              next={next}
              onOpen={open}
              onEdit={() => setEditing(current.id)}
            />
          )}
        </Cloth>
      ) : data.setup && !classes.length ? (
        <StartCard step={data.setup} organizationId={seat.organizationId} onBack={refresh} />
      ) : (
        <Quiet
          text={
            others.length
              ? 'Hoy no te toca. Si vas a cubrir a alguien, abre su clase aquí abajo.'
              : 'El día que haya clase, aquí podrás pasar lista.'
          }
          action={<Button tone="ink" title="Ver el horario" onPress={() => router.navigate('/horario')} />}
        />
      )}

      {(
        [
          [
            today.every((item) => minutesOfDay(new Date(item.startsAt), item.timezone) >= 14 * 60) ? 'La tarde' : 'El día',
            today,
          ],
          ['De otras personas', others],
        ] as const
      ).map(([title, items]) =>
        items.length ? (
          <Part key={title} title={title}>
            <View style={{ gap: 4 }}>
              {items.map((item) => {
                const late = missesList(item, now);
                const unsent = calls.noticeOf(item)?.kind === 'waiting';
                return (
                  <ClassBlock
                    key={item.id}
                    look={item.look}
                    hour={clock(item.startsAt, item.timezone)}
                    name={item.name}
                    flag={unsent ? 'Sin enviar' : late ? classStatus(item, now) : undefined}
                    detail={late ? '' : classStatus(item, now)}
                    worn={['saved', 'cancelled'].includes(classState(item, now))}
                    current={item.id === currentId}
                    onPress={() => open(item)}
                  />
                );
              })}
            </View>
          </Part>
        ) : null
      )}

      {data.pending ? <Pending pending={data.pending} missing={missing} now={now} onOpen={open} /> : null}
    </Screen>
  );
}

const classIsLive = (item: ClubClass, now: Date) =>
  !item.cancelled && Date.parse(item.startsAt) <= now.getTime() && Date.parse(item.endsAt) > now.getTime();

interface DoneProps {
  item: ClubClass;
  now: Date;
  notice: string | null;
  waiting: boolean;
  next?: ClubClass;
  onOpen: (item: ClubClass) => void;
  onEdit: () => void;
}

/** How the class went, and which one comes next. */
function Done({ item, now, notice, waiting, next, onOpen, onEdit }: DoneProps) {
  useAnnounce(waiting ? 'Lista guardada en este móvil' : 'Lista guardada');
  const names = shortNames(item.gymnasts);
  // Nothing to press yet for a class that is still far away.
  const later = next ? isFarAhead(next, now) : false;
  const total = item.gymnasts.length;
  const came = cameIn(item);
  const who = (mark: AttendanceMark) =>
    item.gymnasts.filter((gymnast) => gymnast.mark === mark).flatMap(({ id }) => names.get(id) ?? []);
  const [absent, excused, late] = [who('absent'), who('excused'), who('late')];
  const sentences = [
    isFarAhead(item, now)
      ? `${came === 1 ? 'Viene' : 'Vienen'} ${came} de ${total}.`
      : came === total
        ? `Pleno: ${total} de ${total}.`
        : `${came === 1 ? 'Ha' : 'Han'} venido ${came} de ${total}.`,
    absent.length ? `${absent.length === 1 ? 'Falta' : 'Faltan'} ${joinNames(absent)}.` : '',
    excused.length ? `${excused.length === 1 ? 'Avisó' : 'Avisaron'} ${joinNames(excused)}.` : '',
    late.length ? `${late.length === 1 ? 'Llegó' : 'Llegaron'} tarde ${joinNames(late)}.` : '',
  ];
  return (
    <View style={{ gap: 14 }}>
      <Landed look={item.look} gymnasts={item.gymnasts} />
      <View style={{ paddingHorizontal: 4, gap: 7 }}>
        <Words accessibilityRole="header" accessibilityLiveRegion="polite" weight="display" size={28} tone="paper">
          {waiting ? 'Lista guardada en este móvil' : 'Lista guardada'}
        </Words>
        <Words size={18} tone="paper">
          {sentences.filter(Boolean).join(' ')}
        </Words>
        <Words size={18} tone="paper">
          {!next
            ? 'No queda ninguna lista por pasar.'
            : missesList(next, now)
              ? `Falta la lista de ${next.name}.`
              : `${later ? 'Después,' : 'Ahora toca'} ${next.name}, a las ${clock(next.startsAt, next.timezone)}.`}
        </Words>
      </View>
      {notice ? <Notice text={notice} /> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {next && !later ? <Button tone="onGroup" title={`Pasar ${next.name}`} onPress={() => onOpen(next)} /> : null}
        <Button tone="ghostOnGroup" title="Corregir" onPress={onEdit} />
      </View>
    </View>
  );
}

function Pending({
  pending,
  missing,
  now,
  onOpen,
}: {
  pending: ClubPending;
  missing?: ClubClass;
  now: Date;
  onOpen: (item: ClubClass) => void;
}) {
  const club = useClub();
  const router = useRouter();
  const owed = (pending.owed ?? []).filter(({ families }) => families > 0);
  const families = owed.reduce((sum, line) => sum + line.families, 0);
  const { request } = pending;
  if (!missing && !families && !pending.requests) return null;
  const badge = (name: 'cobros' | 'gimnastas') => (
    <View
      style={{
        width: 42,
        height: 42,
        borderRadius: 21,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: club.fill,
      }}
    >
      <Icon name={name} color={club.soft} />
    </View>
  );
  return (
    <Part title="Pendiente">
      <View>
        {missing ? (
          <Line first>
            <Leotard look={missing.look} width={40} />
            <View style={{ flex: 1 }}>
              <Words weight="semi" size={17}>
                Falta la lista de {missing.name}
              </Words>
              <Words tone="soft">
                {classDay(missing, now)}, {clock(missing.startsAt, missing.timezone)}
              </Words>
            </View>
            <Button tone="soft" title="Pasarla" onPress={() => onOpen(missing)} />
          </Line>
        ) : null}
        {families ? (
          <Line first={!missing}>
            {badge('cobros')}
            <View style={{ flex: 1 }}>
              <Words weight="semi" size={17}>
                {families === 1 ? 'Una familia debe la cuota' : `${families} familias deben la cuota`}
              </Words>
              <Words tone="soft">Suman {owed.map((line) => money(line.cents, line.currency)).join(' y ')}</Words>
            </View>
            <Button tone="soft" title="Ver" label="Ver los cobros" onPress={() => router.navigate('/cobros')} />
          </Line>
        ) : null}
        {pending.requests ? (
          <Line first={!missing && !families}>
            {badge('gimnastas')}
            <View style={{ flex: 1 }}>
              <Words weight="semi" size={17}>
                {request ? `${request.name} quiere probar` : `${pending.requests} quieren probar`}
              </Words>
              <Words tone="soft">{request ? `Lo pide ${request.askedBy}. ` : ''}Se contesta desde la web.</Words>
            </View>
          </Line>
        ) : null}
      </View>
    </Part>
  );
}
