import { useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion, ZoomIn } from 'react-native-reanimated';

import { type Leotard as Look, shortNames } from '@/lib/club-design';
import type { AttendanceMark, ClubGymnast } from '@/lib/club/contracts';
import { INK, mix, PAPER, useClub } from '@/lib/ui/theme';

import { Button, Segmented, useAnnounce, Words } from './controls';
import { Leotard } from './Leotard';

const REASONS = [
  { value: 'absent', label: 'Falta' },
  { value: 'excused', label: 'Avisó' },
  { value: 'late', label: 'Tarde' },
] as const;
const REASON: Record<AttendanceMark, string> = { present: 'viene', absent: 'Falta', excused: 'Avisó', late: 'Tarde' };
export const isOut = (mark?: AttendanceMark | null) => mark === 'absent' || mark === 'excused';

type Marks = Readonly<Record<string, AttendanceMark | undefined>>;

/** Four leotards across, three with big letters, more on a phone lying down or a tablet. */
function useRack(padding: number) {
  const { width, fontScale } = useWindowDimensions();
  const columns = width > 640 ? 7 : width > 480 ? 5 : fontScale > 1.3 ? 3 : 4;
  return Math.floor((width - padding - (columns - 1) * 6) / columns);
}

interface RackProps {
  look: Look;
  gymnasts: readonly ClubGymnast[];
  marks: Marks;
  /** The class is still far away: a tap says that she gave notice. */
  ahead: boolean;
  disabled: boolean;
  tapped: string | null;
  onTap: (gymnastId: string, mark: AttendanceMark) => void;
}

/** The rack of leotards. Everyone starts in; tap who is missing. */
export function Rack({ look, gymnasts, marks, ahead, disabled, tapped, onTap }: RackProps) {
  const club = useClub();
  const calm = useReducedMotion();
  // The margins of the screen, the ones of the cloth, and its edge at night.
  const cell = useRack(32 + 28 + (club.dark ? 3 : 0));
  const names = shortNames(gymnasts);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {gymnasts.map(({ id, name, trial }) => {
        const mark = marks[id] ?? 'present';
        const out = isOut(mark);
        return (
          <Pressable
            key={id}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={`${name}: ${REASON[mark].toLowerCase()}${trial ? ', de prueba' : ''}`}
            accessibilityHint={mark === 'present' ? 'Toca si no ha venido' : 'Toca si ha venido'}
            onPress={() => onTap(id, mark !== 'present' ? 'present' : ahead ? 'excused' : 'absent')}
            style={({ pressed }) => ({
              width: cell,
              minHeight: 104,
              alignItems: 'center',
              gap: 5,
              borderRadius: 18,
              borderCurve: 'continuous',
              paddingHorizontal: 3,
              paddingTop: 11,
              paddingBottom: 7,
              backgroundColor: out ? mix(look.color.base, club.bg, 0.14) : club.bg,
              transform: [{ scale: pressed ? 0.95 : 1 }],
            })}
          >
            {/* Only the leotard that comes back after a tap moves. */}
            <Animated.View
              key={`${mark}`}
              entering={tapped === id && !out && !calm ? ZoomIn.springify().damping(11).stiffness(220) : undefined}
            >
              <Leotard look={look} name={name} empty={out} width={44} />
            </Animated.View>
            <Words size={14} weight="semi" style={{ textAlign: 'center', lineHeight: 17 }}>
              {names.get(id)}
            </Words>
            {/* Its line is always there: nothing jumps under the thumb after a tap. */}
            <Words
              size={14}
              weight="bold"
              tone={mark === 'absent' ? 'due' : 'ink'}
              style={{ minHeight: 17, lineHeight: 17 }}
            >
              {mark !== 'present' ? REASON[mark] : trial ? 'Prueba' : ''}
            </Words>
          </Pressable>
        );
      })}
    </View>
  );
}

function Reasons({
  gymnast,
  name,
  mark,
  onMark,
}: {
  gymnast: ClubGymnast;
  name: string;
  mark: AttendanceMark;
  onMark: (mark: AttendanceMark) => void;
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderRadius: 16,
        paddingLeft: 14,
        paddingRight: 2,
        backgroundColor: '#0a062033',
      }}
    >
      <Words weight="semi" tone="paper">
        {name}
      </Words>
      <Segmented
        onGroup
        label={`Motivo de ${gymnast.name}`}
        options={REASONS}
        value={mark === 'present' ? null : mark}
        onChange={onMark}
      />
    </View>
  );
}

/** The ones who are not simply here, but the last one tapped: hers is in the bar, by the thumb. */
export function OtherReasons({
  gymnasts,
  marks,
  last,
  onMark,
}: {
  gymnasts: readonly ClubGymnast[];
  marks: Marks;
  last: string | null;
  onMark: (id: string, mark: AttendanceMark) => void;
}) {
  const names = shortNames(gymnasts);
  const others = gymnasts.filter(({ id }) => id !== last && (marks[id] ?? 'present') !== 'present');
  if (!others.length) return null;
  return (
    <View style={{ gap: 6 }}>
      {others.map((gymnast) => (
        <Reasons
          key={gymnast.id}
          gymnast={gymnast}
          name={names.get(gymnast.id) ?? gymnast.name}
          mark={marks[gymnast.id] ?? 'present'}
          onMark={(mark) => onMark(gymnast.id, mark)}
        />
      ))}
    </View>
  );
}

interface SaveBarProps {
  look: Look;
  gymnasts: readonly ClubGymnast[];
  marks: Marks;
  last: string | null;
  onMark: (gymnastId: string, mark: AttendanceMark) => void;
  onSave: () => void;
  onCancel?: () => void;
  saving: boolean;
  /** The list was saved before: this is a correction. */
  saved: boolean;
  /** The class is still far away and starts at this time. */
  startsAt?: string;
  unchanged: boolean;
  notice: string | null;
}

/** Always over the menu: how many come, the reason of the last one, and saving. */
export function SaveBar({
  look,
  gymnasts,
  marks,
  last,
  onMark,
  onSave,
  onCancel,
  saving,
  saved,
  startsAt,
  unchanged,
  notice,
}: SaveBarProps) {
  const club = useClub();
  const names = shortNames(gymnasts);
  const markOf = (id: string) => marks[id] ?? 'present';
  const noted = gymnasts.filter(({ id }) => markOf(id) !== 'present').length;
  const out = gymnasts.filter(({ id }) => isOut(markOf(id))).length;
  const here = gymnasts.length - out;
  const tapped = gymnasts.find(({ id }) => id === last && markOf(id) !== 'present');
  const says = startsAt
    ? noted
      ? `${noted} ${noted === 1 ? 'ha avisado' : 'han avisado'}`
      : `Empieza a las ${startsAt}`
    : `${here} ${here === 1 ? 'viene' : 'vienen'}${out ? `, ${out} ${out === 1 ? 'falta' : 'faltan'}` : ''}`;
  return (
    <View
      style={{
        marginHorizontal: 10,
        gap: 9,
        borderRadius: 26,
        borderCurve: 'continuous',
        // Its own edge: under it there is cloth of the same colour.
        borderWidth: 2,
        borderColor: club.bg,
        padding: 9,
        backgroundColor: look.color.base,
        boxShadow: '0 -6px 26px #0b0d2026',
      }}
    >
      {notice ? <Notice text={notice} /> : null}
      {/* This line is always there: the bar does not grow under the thumb after the first tap. */}
      <View style={{ minHeight: 50, justifyContent: 'center' }}>
        {tapped ? (
          <Animated.View key={tapped.id} entering={FadeIn.duration(140)}>
            <Reasons
              gymnast={tapped}
              name={names.get(tapped.id) ?? tapped.name}
              mark={markOf(tapped.id)}
              onMark={(mark) => onMark(tapped.id, mark)}
            />
          </Animated.View>
        ) : (
          <Words tone="paper" style={{ paddingHorizontal: 6 }}>
            {noted
              ? 'Toca otra vez a quien sí ha venido.'
              : startsAt
                ? 'Toca a quien haya avisado.'
                : 'Toca a quien falte.'}
          </Words>
        )}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingLeft: 6 }}>
        <Words tone="paper" size={18} weight="bold" accessibilityLiveRegion="polite" style={{ flex: 1, minWidth: 90 }}>
          {says}
        </Words>
        {onCancel ? <Button tone="ghostOnGroup" title="Cancelar" onPress={onCancel} disabled={saving} /> : null}
        <View>
          <Button
            tone="onGroup"
            title={startsAt ? 'Guardar avisos' : saved ? 'Guardar cambios' : 'Guardar lista'}
            busy={saving}
            disabled={!gymnasts.length || unchanged}
            onPress={onSave}
          />
        </View>
      </View>
    </View>
  );
}

export function Notice({ text }: { text: string }) {
  useAnnounce(text);
  return (
    <View
      accessibilityLiveRegion="assertive"
      style={{ borderRadius: 16, paddingHorizontal: 14, paddingVertical: 11, backgroundColor: PAPER }}
    >
      <Words weight="semi" style={{ color: INK }}>
        {text}
      </Words>
    </View>
  );
}

/** Who came, all together, once it is saved: they land one after another. */
export function Landed({ look, gymnasts }: { look: Look; gymnasts: readonly ClubGymnast[] }) {
  const club = useClub();
  const calm = useReducedMotion();
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 7,
        borderRadius: 20,
        borderCurve: 'continuous',
        padding: 13,
        backgroundColor: club.bg,
      }}
    >
      {gymnasts.map(({ id, name, mark }, index) => (
        <Animated.View
          key={id}
          entering={
            calm
              ? undefined
              : ZoomIn.delay(Math.min(index * 45, 900))
                  .springify()
                  .damping(10)
                  .stiffness(180)
          }
        >
          <Leotard look={look} name={name} empty={isOut(mark)} width={39} />
        </Animated.View>
      ))}
    </View>
  );
}
