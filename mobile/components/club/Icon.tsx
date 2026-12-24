import Svg, { Path } from 'react-native-svg';

/** One hand, one stroke: the same drawings as the web (ClubIcon). */
const ICONS = {
  hoy: 'M4 12a8 8 0 1 0 16 0 8 8 0 0 0-16 0ZM12 7.5V12l3 2',
  gimnastas:
    'M9 4c.6 2.4 5.4 2.4 6 0l3 1.4 3 6-3 1.4-1.6-2.4c-.4 3-.2 4.6.2 6-1.6.6-3 1.8-3.4 3.6h-2.4c-.4-1.8-1.8-3-3.4-3.6.4-1.4.6-3 .2-6L6 12.8 3 11.4l3-6L9 4Z',
  horario: 'M4 6h16v14H4zM4 10.5h16M9 3.5V7M15 3.5V7',
  cobros: 'M4 7h16v11H4zM4 11h16M8 15h3',
  club: 'M4 20V9l8-5 8 5v11M9.5 20v-6h5v6',
  avisos: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15L6 16.5ZM10 21h4',
  buscar: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM15.5 15.5 20 20',
  cerrar: 'M6 6l12 12M18 6 6 18',
  izquierda: 'M14.5 6l-6 6 6 6',
  derecha: 'M9.5 6l6 6-6 6',
  cuenta: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM5 20c.6-3.6 3.4-5.5 7-5.5s6.4 1.9 7 5.5',
  hecho: 'M5 12.5l4.5 4.5L19 7.5',
  candado: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
} as const;
export type IconName = keyof typeof ICONS;

/** Decorative: there is always a word next to it, or a label on what is pressed. */
export function Icon({ name, color, size = 22 }: { name: IconName; color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessible={false} importantForAccessibility="no">
      <Path d={ICONS[name]} stroke={color} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function Mark({ size = 34, color }: { size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" fill="none" accessible={false} importantForAccessibility="no">
      <Path d="M19.4 13.8H47.1C50.8 13.8 52.9 18.1 50.6 21L29.7 49.4H16.8L37.8 22.7H14.2L19.4 13.8Z" fill={color} />
      <Path
        d="M17.7 43.2C23.1 35.3 31.5 28.1 42.5 21.9H52C45.3 30.1 37.1 37.3 27.1 43.2H17.7Z"
        fill={color}
        opacity={0.82}
      />
      <Path d="M16.8 49.4H42.7C46.1 49.4 49.2 47.5 50.7 44.5L53 39.8H28.1L16.8 49.4Z" fill={color} />
    </Svg>
  );
}
