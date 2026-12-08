import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useRef, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { C, R, font, shadow } from '@/lib/theme';
import type { WaitLevel } from '@/lib/types';
import { Pressy } from './Pressy';
import { T } from './T';

type Demo = { demo?: string };

/** Cream page with safe-area top padding. */
export function Page({ children, style, padTop = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; padTop?: boolean }) {
  const insets = useSafeAreaInsets();
  return <View style={[{ flex: 1, backgroundColor: C.cream, paddingTop: padTop ? insets.top : 0 }, style]}>{children}</View>;
}

export function TopBar({ title, right, onBack, transparent }: { title?: string; right?: ReactNode; onBack?: () => void; transparent?: boolean }) {
  return (
    <View style={[styles.topbar, transparent && { backgroundColor: 'transparent' }]}>
      <RoundIcon icon="chevron-back" demo="back" onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))} />
      <T v="h3" style={{ flex: 1, textAlign: 'center' }} numberOfLines={1}>{title}</T>
      <View style={{ minWidth: 40, alignItems: 'flex-end' }}>{right}</View>
    </View>
  );
}

export function RoundIcon({ icon, onPress, demo, color = C.charcoal, bg = C.card, size = 40 }: { icon: keyof typeof Ionicons.glyphMap; onPress?: () => void; color?: string; bg?: string; size?: number } & Demo) {
  return (
    <Pressy dataSet={{ demo }} onPress={onPress} style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }, shadow(1)]}>
      <Ionicons name={icon} size={size * 0.5} color={color} />
    </Pressy>
  );
}

export function Button({ title, onPress, tone = 'primary', disabled, loading, icon, style, demo, small }: {
  title: string; onPress?: () => void; tone?: 'primary' | 'ghost' | 'soft' | 'dark' | 'basil'; disabled?: boolean; loading?: boolean;
  icon?: keyof typeof Ionicons.glyphMap; style?: StyleProp<ViewStyle>; small?: boolean;
} & Demo) {
  const bg = { primary: C.tomato, ghost: 'transparent', soft: C.tomatoSoft, dark: C.charcoal, basil: C.basil }[tone];
  const fg = tone === 'ghost' || tone === 'soft' ? C.tomato : '#fff';
  return (
    <Pressy dataSet={{ demo, disabled: disabled ? 'true' : undefined }} disabled={disabled || loading} onPress={onPress}
      style={[styles.btn, small && styles.btnSmall, { backgroundColor: bg, opacity: disabled ? 0.45 : 1 }, tone === 'ghost' && { borderWidth: 1.5, borderColor: C.tomato }, tone === 'primary' && shadow(2), style]}>
      {loading ? <ActivityIndicator color={fg} /> : (
        <>
          {icon && <Ionicons name={icon} size={small ? 15 : 18} color={fg} />}
          <T v={small ? 'title' : 'h3'} color={fg} style={small ? { fontSize: 13.5 } : null}>{title}</T>
        </>
      )}
    </Pressy>
  );
}

export function Card({ children, style, demo }: { children: ReactNode; style?: StyleProp<ViewStyle> } & Demo) {
  return <View dataSet={{ demo }} style={[styles.card, shadow(1), style]}>{children}</View>;
}

export function Chip({ label, active, onPress, demo, emoji, tone = 'tomato' }: { label: string; active?: boolean; onPress?: () => void; emoji?: string; tone?: 'tomato' | 'basil' | 'saffron' } & Demo) {
  const color = { tomato: C.tomato, basil: C.basil, saffron: '#B87500' }[tone];
  const soft = { tomato: C.tomatoSoft, basil: C.basilSoft, saffron: C.saffronSoft }[tone];
  return (
    <Pressy dataSet={{ demo, active: active ? 'true' : 'false' }} onPress={onPress} scaleTo={0.92}
      style={[styles.chip, active ? { backgroundColor: soft, borderColor: color } : null]}>
      {emoji ? <T style={{ fontSize: 13 }}>{emoji}</T> : null}
      <T v="small" color={active ? color : C.ink} style={{ ...font(active ? 800 : 700) }}>{label}</T>
    </Pressy>
  );
}

export function Tag({ label, color = C.tomato, bg = C.tomatoSoft }: { label: string; color?: string; bg?: string }) {
  return (
    <View style={{ backgroundColor: bg, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1.5 }}>
      <T v="caption" color={color} style={{ fontSize: 10.5 }}>{label}</T>
    </View>
  );
}

const waitStyle: Record<WaitLevel, { color: string; bg: string; label: string }> = {
  fast: { color: C.basil, bg: C.basilSoft, label: '出餐快' },
  normal: { color: '#B87500', bg: C.saffronSoft, label: '稍等' },
  busy: { color: C.tomatoDark, bg: C.tomatoSoft, label: '排队中' },
  closed: { color: C.muted, bg: '#F1ECE7', label: '休息中' },
};

/** Live wait badge: pulsing dot + minutes, bounces whenever the number changes. */
export function WaitBadge({ level, minutes, queue, demo, compact }: { level: WaitLevel; minutes: number; queue?: number; compact?: boolean } & Demo) {
  const s = waitStyle[level] ?? waitStyle.normal;
  const pulse = useSharedValue(1);
  const pop = useSharedValue(1);
  const first = useRef(true);
  useEffect(() => {
    pulse.set(withRepeat(withSequence(withTiming(0.35, { duration: 700 }), withTiming(1, { duration: 700 })), -1));
  }, [pulse]);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    pop.set(withSequence(withTiming(1.25, { duration: 140 }), withSpring(1, { damping: 6, stiffness: 220 })));
  }, [minutes, level, pop]);
  const dot = useAnimatedStyle(() => ({ opacity: pulse.value }));
  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  return (
    <Animated.View dataSet={{ demo, level, minutes }} style={[styles.wait, { backgroundColor: s.bg }, popStyle]}>
      <Animated.View style={[styles.waitDot, { backgroundColor: s.color }, level !== 'closed' && dot]} />
      <T v="caption" color={s.color} style={{ ...font(800), fontSize: compact ? 11 : 11.5 }}>
        {level === 'closed' ? '休息中' : `约 ${minutes} 分钟${queue != null && !compact ? ` · ${queue} 单排队` : ''}`}
      </T>
    </Animated.View>
  );
}

export function Stars({ value, size = 12 }: { value: number; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 1 }}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Ionicons key={i} name={value >= i ? 'star' : value >= i - 0.5 ? 'star-half' : 'star-outline'} size={size} color={C.saffron} />
      ))}
    </View>
  );
}

export function Empty({ emoji, title, hint, action }: { emoji: string; title: string; hint?: string; action?: ReactNode }) {
  const bob = useSharedValue(0);
  useEffect(() => {
    bob.set(withRepeat(withSequence(withTiming(-8, { duration: 900 }), withTiming(0, { duration: 900 })), -1));
  }, [bob]);
  const anim = useAnimatedStyle(() => ({ transform: [{ translateY: bob.value }] }));
  return (
    <View style={styles.empty}>
      <Animated.Text style={[{ fontSize: 64 }, anim]}>{emoji}</Animated.Text>
      <T v="h3" style={{ marginTop: 12 }}>{title}</T>
      {!!hint && <T v="small" style={{ marginTop: 6, textAlign: 'center' }}>{hint}</T>}
      {action ? <View style={{ marginTop: 18 }}>{action}</View> : null}
    </View>
  );
}

export function Loading({ label = '加载中…' }: { label?: string }) {
  return (
    <View style={styles.empty}>
      <ActivityIndicator color={C.tomato} size="large" />
      <T v="small" style={{ marginTop: 10 }}>{label}</T>
    </View>
  );
}

export function Section({ title, right, children, style }: { title: string; right?: ReactNode; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ marginTop: 22 }, style]}>
      <View style={styles.sectionHead}>
        <T v="h2">{title}</T>
        {right}
      </View>
      {children}
    </View>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[{ height: 1, backgroundColor: C.line }, style]} />;
}

/** Price with a small ¥ and an optional struck-through original price. */
export function Price({ cents, original, size = 20, color = C.tomato }: { cents: number; original?: number | null; size?: number; color?: string }) {
  const v = cents / 100;
  const text = Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/0$/, '');
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
      <T style={{ ...font(800, true), fontSize: size * 0.62, color }}>¥</T>
      <T style={{ ...font(800, true), fontSize: size, lineHeight: size * 1.2, color, marginLeft: -3 }}>{text}</T>
      {original != null && original > cents && (
        <T v="caption" style={{ textDecorationLine: 'line-through', color: C.faint }}>¥{original / 100}</T>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  topbar: { height: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 8 },
  btn: { height: 52, borderRadius: R.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 22 },
  btnSmall: { height: 36, paddingHorizontal: 14, gap: 5 },
  card: { backgroundColor: C.card, borderRadius: R.xl, padding: 16 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, height: 32, borderRadius: R.pill, backgroundColor: C.card, borderWidth: 1.5, borderColor: C.line },
  wait: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: R.pill, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start' },
  waitDot: { width: 6, height: 6, borderRadius: 3 },
  empty: { alignItems: 'center', justifyContent: 'center', paddingVertical: 56, paddingHorizontal: 32 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, paddingHorizontal: 18 },
});
