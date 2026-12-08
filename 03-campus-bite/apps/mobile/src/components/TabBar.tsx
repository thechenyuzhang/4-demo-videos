import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCart } from '@/lib/queries';
import { C, font, shadow } from '@/lib/theme';
import { Pressy } from './Pressy';
import { T } from './T';

const meta: Record<string, { label: string; icon: keyof typeof Ionicons.glyphMap; active: keyof typeof Ionicons.glyphMap; demo: string }> = {
  index: { label: '首页', icon: 'home-outline', active: 'home', demo: 'tab-home' },
  orders: { label: '订单', icon: 'receipt-outline', active: 'receipt', demo: 'tab-orders' },
  cart: { label: '购物车', icon: 'basket-outline', active: 'basket', demo: 'tab-cart' },
  me: { label: '我的', icon: 'person-outline', active: 'person', demo: 'tab-me' },
};

function TabItem({ name, focused, onPress, badge }: { name: string; focused: boolean; onPress: () => void; badge?: number }) {
  const m = meta[name];
  const s = useSharedValue(1);
  useEffect(() => {
    if (focused) s.set(withSequence(withTiming(0.8, { duration: 90 }), withSpring(1, { damping: 5, stiffness: 260 })));
  }, [focused, s]);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Pressy dataSet={{ demo: m.demo, active: focused ? 'true' : 'false' }} onPress={onPress} style={styles.item} scaleTo={0.88}>
      <Animated.View style={anim}>
        <Ionicons name={focused ? m.active : m.icon} size={24} color={focused ? C.tomato : C.muted} />
        {!!badge && <Badge n={badge} />}
      </Animated.View>
      <T style={{ ...font(focused ? 800 : 700), fontSize: 11, color: focused ? C.tomato : C.muted, marginTop: 2 }}>{m.label}</T>
    </Pressy>
  );
}

function Badge({ n }: { n: number }) {
  const s = useSharedValue(1);
  const prev = useRef(n);
  useEffect(() => {
    if (n > prev.current) s.set(withSequence(withTiming(1.5, { duration: 120 }), withSpring(1, { damping: 5, stiffness: 240 })));
    prev.current = n;
  }, [n, s]);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Animated.View dataSet={{ demo: 'cart-badge', count: n }} style={[styles.badge, anim]}>
      <T style={{ ...font(900), fontSize: 10, color: '#fff', lineHeight: 13 }}>{n > 99 ? '99+' : n}</T>
    </Animated.View>
  );
}

function AIButton() {
  const glow = useSharedValue(0);
  useEffect(() => {
    glow.set(withRepeat(withSequence(withTiming(1, { duration: 1400 }), withTiming(0, { duration: 1400 })), -1));
  }, [glow]);
  const ring = useAnimatedStyle(() => ({ opacity: 0.35 * (1 - glow.value), transform: [{ scale: 1 + glow.value * 0.35 }] }));
  return (
    <View style={styles.aiWrap}>
      <Animated.View style={[styles.aiRing, ring]} />
      <Pressy dataSet={{ demo: 'tab-ai' }} onPress={() => router.push('/assistant')} scaleTo={0.88} style={[styles.ai, shadow(3)]}>
        <LinearGradient colors={[C.saffron, C.tomato]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <Ionicons name="sparkles" size={24} color="#fff" />
      </Pressy>
      <T style={{ ...font(800), fontSize: 11, color: C.tomato, marginTop: 3 }}>AI 点餐</T>
    </View>
  );
}

/** Playful bottom tab bar with a raised AI 点餐 button in the middle. */
export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const cart = useCart();
  const go = (_name: string, key: string, focused: boolean) => {
    const ev = emitter.emit({ type: 'tabPress', target: key, canPreventDefault: true });
    if (!focused && !ev.defaultPrevented) navigateToTab(key);
  };
  const items = state.routes.map((r, i) => ({ route: r, focused: state.index === i }));
  const left = items.slice(0, 2);
  const right = items.slice(2);
  return (
    <View style={[styles.bar, shadow(2), { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {left.map(({ route, focused }) => <TabItem key={route.key} name={route.name} focused={focused} onPress={() => go(route.name, route.key, focused)} />)}
      <AIButton />
      {right.map(({ route, focused }) => (
        <TabItem key={route.key} name={route.name} focused={focused} badge={route.name === 'cart' ? cart.data?.count : undefined} onPress={() => go(route.name, route.key, focused)} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'flex-end', backgroundColor: C.card, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingTop: 8, paddingHorizontal: 6 },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', height: 50 },
  badge: { position: 'absolute', top: -5, right: -11, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: C.tomato, borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  aiWrap: { flex: 1, alignItems: 'center', marginTop: -26 },
  aiRing: { position: 'absolute', top: 0, width: 58, height: 58, borderRadius: 29, backgroundColor: C.tomato },
  ai: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 4, borderColor: '#fff' },
});
