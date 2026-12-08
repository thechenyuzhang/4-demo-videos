import { Text, type TextProps, type TextStyle } from 'react-native';

import { C, font } from '@/lib/theme';

type Variant = 'display' | 'h1' | 'h2' | 'h3' | 'title' | 'body' | 'small' | 'caption' | 'price' | 'num';

const variants: Record<Variant, TextStyle> = {
  display: { ...font(800, true), fontSize: 34, lineHeight: 40, color: C.charcoal },
  h1: { ...font(900), fontSize: 24, lineHeight: 30, color: C.charcoal },
  h2: { ...font(900), fontSize: 20, lineHeight: 26, color: C.charcoal },
  h3: { ...font(800), fontSize: 17, lineHeight: 22, color: C.charcoal },
  title: { ...font(800), fontSize: 15, lineHeight: 20, color: C.charcoal },
  body: { ...font(600), fontSize: 14, lineHeight: 20, color: C.ink },
  small: { ...font(600), fontSize: 12.5, lineHeight: 17, color: C.muted },
  caption: { ...font(700), fontSize: 11, lineHeight: 14, color: C.muted },
  price: { ...font(800, true), fontSize: 20, lineHeight: 24, color: C.tomato },
  num: { ...font(800, true), fontSize: 16, lineHeight: 20, color: C.charcoal },
};

export function T({ v = 'body', style, color, ...rest }: TextProps & { v?: Variant; color?: string }) {
  return <Text {...rest} style={[variants[v], color ? { color } : null, style]} />;
}
