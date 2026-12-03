import { Platform } from 'react-native';

export const colors = {
  background: '#F6F5F1',
  surface: '#FFFFFF',
  surfaceSecondary: '#EFEEE9',
  surfaceSunken: '#E9E7E1',
  ink: '#191A18',
  textPrimary: '#191A18',
  textSecondary: '#676963',
  textMuted: '#8B8C86',
  border: '#DDDCD6',
  borderStrong: '#C9C7BF',
  brand: '#F15A29',
  brandPressed: '#D94C20',
  brandMuted: '#FDE8E1',
  brandSoft: '#FEF3EE',
  success: '#187657',
  successMuted: '#E4F4EC',
  warning: '#A96311',
  warningMuted: '#FBF0DF',
  danger: '#B42318',
  dangerMuted: '#F8E4E2',
  onBrand: '#FFFFFF',
  onInk: '#FFFFFF',
  scrim: 'rgba(25,26,24,0.5)',
} as const;

export const space = {
  2: 2,
  4: 4,
  6: 6,
  8: 8,
  12: 12,
  16: 16,
  20: 20,
  24: 24,
  32: 32,
  40: 40,
  48: 48,
} as const;

export const radius = {
  sm: 6,
  md: 10,
  lg: 14,
  xl: 18,
  pill: 999,
} as const;

export const type = {
  micro: 11,
  meta: 12,
  secondary: 14,
  body: 16,
  title: 18,
  heading: 20,
  screen: 26,
  money: 32,
} as const;

/** Ancho máximo del contenido en pantallas grandes (iPad / computadora). */
export const contentMaxWidth = 640;

/** Sombra suave y consistente. En web se traduce a box-shadow. */
export function elevation(level: 1 | 2 | 3) {
  const map = {
    1: { opacity: 0.06, radius: 4, y: 1 },
    2: { opacity: 0.08, radius: 12, y: 4 },
    3: { opacity: 0.16, radius: 28, y: 12 },
  }[level];
  return Platform.select({
    android: { elevation: level * 2 },
    default: {
      shadowColor: '#2B2118',
      shadowOpacity: map.opacity,
      shadowRadius: map.radius,
      shadowOffset: { width: 0, height: map.y },
    },
  });
}

export const tabular = { fontVariant: ['tabular-nums'] as 'tabular-nums'[] };
