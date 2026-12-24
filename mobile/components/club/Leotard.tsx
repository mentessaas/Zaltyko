import { useId } from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';
import Svg, { ClipPath, Defs, G, Path, Text as SvgText } from 'react-native-svg';

import { initials, LEOTARD_SHAPES, type Leotard as Look } from '@/lib/club-design';
import { font, mix, PAPER, useClub } from '@/lib/ui/theme';

interface LeotardProps {
  look: Look;
  /** Whose leotard it is: writes the initials. */
  name?: string;
  /** Only the dashed outline: the gymnast is not here. */
  empty?: boolean;
  width: number;
}

/** Decorative on purpose: the name or the group is always written next to it. */
export function Leotard({ look, name, empty = false, width }: LeotardProps) {
  const club = useClub();
  const clip = `leotard-${useId().replace(/[^\w]/g, '')}`;
  const outline = LEOTARD_SHAPES[look.shape];
  return (
    <Svg width={width} height={(width * 72) / 64} viewBox="0 0 64 72" accessible={false} importantForAccessibility="no">
      {empty ? (
        <Path d={outline} fill="none" stroke={club.soft} strokeWidth={2} strokeDasharray="4 4" />
      ) : (
        <>
          <Defs>
            <ClipPath id={clip}>
              <Path d={outline} />
            </ClipPath>
          </Defs>
          {/* At night a dark leotard would melt into the background. */}
          <Path d={outline} fill={look.color.base} stroke={club.dark ? '#ffffff4d' : 'none'} strokeWidth={2} />
          <G clipPath={`url(#${clip})`}>
            <Path d={look.cut.path} fill={look.color.light} />
          </G>
          {name
            ? // Twice: the first one is the edge that makes it readable on any cut.
              (['edge', 'letters'] as const).map((layer) => (
                <SvgText
                  key={layer}
                  x={32}
                  y={38}
                  textAnchor="middle"
                  fontFamily={font.display}
                  fontSize={19}
                  fill={layer === 'edge' ? look.color.base : PAPER}
                  stroke={layer === 'edge' ? look.color.base : 'none'}
                  strokeWidth={layer === 'edge' ? 7 : 0}
                  strokeLinejoin="round"
                >
                  {initials(name)}
                </SvgText>
              ))
            : null}
        </>
      )}
    </Svg>
  );
}

/** A surface of the group's own cloth. `worn`: it is over, it steps back. */
export function Cloth({ look, worn = false, style, children, ...props }: ViewProps & { look: Look; worn?: boolean }) {
  const club = useClub();
  const { base } = look.color;
  return (
    <View
      style={[
        {
          overflow: 'hidden',
          borderCurve: 'continuous',
          backgroundColor: worn ? mix(base, club.bg, 0.14) : base,
          // The navy one is almost the night itself.
          ...(club.dark && !worn ? { borderWidth: 1.5, borderColor: '#ffffff4d' } : {}),
        },
        style,
      ]}
      {...props}
    >
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg
          width="100%"
          height="100%"
          viewBox="0 0 64 72"
          preserveAspectRatio="xMidYMid slice"
          accessible={false}
          importantForAccessibility="no"
        >
          <Path d={look.cut.path} fill={worn ? mix(base, club.bg, 0.24) : mix(base, '#0a0620', 0.8)} />
        </Svg>
      </View>
      {children}
    </View>
  );
}
