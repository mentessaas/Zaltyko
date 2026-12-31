import { type ReactNode, useEffect } from 'react';
import { AccessibilityInfo, ActivityIndicator, Platform, Pressable, Text, type TextProps, View } from 'react-native';

import type { AttendanceMark } from '@/lib/club/contracts';
import { font, INK, PAPER, useClub } from '@/lib/ui/theme';

type Tone = 'ink' | 'soft' | 'due' | 'done' | 'paper' | 'go';
interface WordsProps extends TextProps {
  size?: number;
  weight?: 'text' | 'semi' | 'bold' | 'display' | 'heavy';
  tone?: Tone;
}

/** Every word of the app. Big system letters are honoured, up to where the screens hold. */
export function Words({ size = 16, weight = 'text', tone = 'ink', style, ...props }: WordsProps) {
  const club = useClub();
  const title = weight === 'display' || weight === 'heavy';
  return (
    <Text
      maxFontSizeMultiplier={title ? 1.3 : 1.7}
      style={[
        {
          fontFamily: font[weight],
          fontSize: size,
          lineHeight: Math.round(size * (title ? 1.1 : 1.38)),
          color: tone === 'paper' ? PAPER : club[tone],
          ...(title ? { letterSpacing: -size * 0.012 } : {}),
        },
        style,
      ]}
      {...props}
    />
  );
}

/** Says it aloud on iPhone, where a live region is not read. Android has `accessibilityLiveRegion`. */
export function useAnnounce(text: string | null) {
  useEffect(() => {
    if (text && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(text);
  }, [text]);
}

interface ButtonProps {
  title: string;
  onPress: () => void;
  /** `go`: the one thing to do on the screen. `onGroup`: on top of a group's cloth. `onSun`, `paper`, `ghostOnSun`: on a light cloth, the same at night. */
  tone?: 'go' | 'soft' | 'ghost' | 'onGroup' | 'ghostOnGroup' | 'ink' | 'onSun' | 'paper' | 'ghostOnSun';
  busy?: boolean;
  disabled?: boolean;
  /** When the words are not enough by themselves. */
  label?: string;
  wide?: boolean;
}

export function Button({
  title,
  onPress,
  tone = 'go',
  busy = false,
  disabled = false,
  label,
  wide = false,
}: ButtonProps) {
  const club = useClub();
  const [back, front] = {
    go: [club.go, club.goInk],
    soft: [club.fill, club.ink],
    ghost: ['transparent', club.ink],
    onGroup: [PAPER, INK],
    ghostOnGroup: ['transparent', PAPER],
    ink: [club.ink, club.bg],
    onSun: [INK, PAPER],
    paper: [PAPER, INK],
    ghostOnSun: ['transparent', INK],
  }[tone] as [string, string];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label ?? title}
      accessibilityState={{ disabled, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 50,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        borderRadius: 15,
        borderCurve: 'continuous',
        paddingHorizontal: tone.startsWith('ghost') ? 12 : 20,
        paddingVertical: 10,
        backgroundColor: back,
        opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
        transform: [{ scale: pressed ? 0.97 : 1 }],
        ...(wide ? { alignSelf: 'stretch' } : { alignSelf: 'flex-start' }),
      })}
    >
      {busy ? <ActivityIndicator color={front} /> : null}
      <Words weight="bold" style={{ color: front, textAlign: 'center' }}>
        {title}
      </Words>
    </Pressable>
  );
}

interface SegmentedProps<T extends string> {
  /** Says what is being chosen; read aloud, not shown. */
  label: string;
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
  onGroup?: boolean;
}

/** A choice between two to four short words. */
export function Segmented<T extends string>({ label, options, value, onChange, onGroup = false }: SegmentedProps<T>) {
  const club = useClub();
  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 2,
        borderRadius: 13,
        padding: 3,
        backgroundColor: onGroup ? 'transparent' : club.fill,
      }}
    >
      {options.map((option) => {
        const chosen = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected: chosen }}
            accessibilityLabel={`${label}: ${option.label}`}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => ({
              minHeight: 44,
              justifyContent: 'center',
              borderRadius: 11,
              paddingHorizontal: 14,
              backgroundColor: chosen ? (onGroup ? PAPER : club.ink) : 'transparent',
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Words
              size={15}
              weight="semi"
              style={{ color: chosen ? (onGroup ? INK : club.bg) : onGroup ? PAPER : club.ink }}
            >
              {option.label}
            </Words>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The last classes at a glance, oldest first. Said with words next to it. */
export function Dots({ marks }: { marks: readonly AttendanceMark[] }) {
  const club = useClub();
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', gap: 4 }}>
      {marks.map((mark, index) => {
        const out = mark === 'absent' || mark === 'excused';
        return (
          <View
            key={index}
            style={{
              width: 10,
              height: 18,
              borderRadius: 4,
              overflow: 'hidden',
              justifyContent: 'flex-end',
              backgroundColor: out ? 'transparent' : mark === 'late' ? club.fill2 : club.ink,
              borderWidth: out ? 2 : 0,
              borderColor: club.soft,
            }}
          >
            {mark === 'late' ? <View style={{ height: 9, backgroundColor: club.ink }} /> : null}
          </View>
        );
      })}
    </View>
  );
}

/** A part of a screen, with its title. */
export function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 12 }}>
      <Words accessibilityRole="header" size={24} weight="display">
        {title}
      </Words>
      {children}
    </View>
  );
}

/** A line of a list, separated from the one before. */
export function Line({ first = false, children }: { first?: boolean; children: ReactNode }) {
  const club = useClub();
  return (
    <View
      style={{
        minHeight: 60,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 11,
        borderTopWidth: first ? 0 : 1,
        borderColor: club.line,
      }}
    >
      {children}
    </View>
  );
}
