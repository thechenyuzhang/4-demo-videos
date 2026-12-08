import { Platform, type TextStyle } from 'react-native';

/** Warm, appetizing palette of the student app. */
export const C = {
  cream: '#FFF8F0',
  cream2: '#FFF1E4',
  card: '#FFFFFF',
  tomato: '#FF5A36',
  tomatoDark: '#E8401C',
  tomatoSoft: '#FFE6DD',
  saffron: '#FFB020',
  saffronSoft: '#FFF1D2',
  basil: '#2F9E44',
  basilSoft: '#E2F5E5',
  charcoal: '#2A2522',
  ink: '#4A4039',
  muted: '#8F8379',
  faint: '#B9ADA2',
  line: '#F2E6DA',
  shadow: '#B4502A',
  overlay: 'rgba(42, 37, 34, 0.45)',
} as const;

export const R = { sm: 12, md: 16, lg: 20, xl: 24, xxl: 28, pill: 999 } as const;

export const shadow = (level: 1 | 2 | 3 = 1) =>
  Platform.select({
    web: { boxShadow: ['0 4px 14px rgba(180,80,42,0.08)', '0 10px 28px rgba(180,80,42,0.12)', '0 18px 44px rgba(180,80,42,0.18)'][level - 1] } as object,
    default: { shadowColor: C.shadow, shadowOpacity: [0.08, 0.12, 0.18][level - 1], shadowRadius: [10, 18, 28][level - 1], shadowOffset: { width: 0, height: [4, 8, 14][level - 1] }, elevation: level * 3 },
  });

const CJK = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';

type Weight = 600 | 700 | 800 | 900;

/** Chunky friendly type: Nunito for text, Baloo 2 for display numbers; CJK falls back to PingFang SC. */
export function font(weight: Weight = 700, display = false): TextStyle {
  const family = display
    ? weight >= 800 ? 'Baloo2_800ExtraBold' : 'Baloo2_700Bold'
    : { 600: 'Nunito_600SemiBold', 700: 'Nunito_700Bold', 800: 'Nunito_800ExtraBold', 900: 'Nunito_900Black' }[weight];
  if (Platform.OS === 'web') {
    return { fontFamily: `${family}, ${CJK}`, fontWeight: String(weight) as TextStyle['fontWeight'] };
  }
  return { fontFamily: family };
}
