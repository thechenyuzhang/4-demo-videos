import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInRight, ZoomIn, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { yuan } from '@/lib/format';
import { C, R, font, shadow } from '@/lib/theme';
import type { DishCard, Shop } from '@/lib/types';
import { Img } from './Img';
import { Pressy } from './Pressy';
import { T } from './T';
import { Button, WaitBadge } from './ui';

export type Part =
  | { kind: 'text'; text: string }
  | { kind: 'tool'; name: string; label: string; done: boolean }
  | { kind: 'dishes'; title: string; dishes: DishCard[] }
  | { kind: 'shops'; shops: Shop[] }
  | { kind: 'cart'; dish: DishCard; qty: number; options_text: string; merchant_id: number; cart_count: number; cart_total_cents: number; shop_subtotal_cents: number }
  | { kind: 'error'; message: string };

const toolEmoji: Record<string, string> = { search_menu: '🔍', recommend: '🧠', add_to_cart: '🛒', estimate_wait: '⏱️' };

export function ToolChip({ part }: { part: Extract<Part, { kind: 'tool' }> }) {
  const spin = useSharedValue(0);
  useEffect(() => {
    spin.set(part.done ? 0 : withRepeat(withTiming(360, { duration: 900 }), -1));
  }, [part.done, spin]);
  const anim = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value}deg` }] }));
  return (
    <Animated.View entering={ZoomIn.springify().damping(14)} dataSet={{ demo: 'ai-tool', tool: part.name, state: part.done ? 'done' : 'running' }}
      style={[styles.tool, part.done && { backgroundColor: C.basilSoft }]}>
      <T style={{ fontSize: 13 }}>{toolEmoji[part.name] ?? '🛠️'}</T>
      <T style={{ ...font(800), fontSize: 12, color: part.done ? C.basil : '#B87500' }}>{part.label}</T>
      {part.done ? <Ionicons name="checkmark-circle" size={14} color={C.basil} /> : <Animated.View style={anim}><Ionicons name="sync" size={13} color="#B87500" /></Animated.View>}
    </Animated.View>
  );
}

export function DishCards({ part, onAdd, added }: { part: Extract<Part, { kind: 'dishes' }>; onAdd: (d: DishCard) => void; added: Set<number> }) {
  return (
    <View dataSet={{ demo: 'ai-dishes' }} style={{ marginTop: 4 }}>
      <T v="caption" style={{ marginBottom: 6, marginLeft: 2 }}>{part.title}</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 20 }}>
        {part.dishes.map((d, i) => (
          <Animated.View key={d.id} entering={FadeInRight.delay(i * 90).springify().damping(15)} dataSet={{ demo: `ai-dish-${d.id}` }} style={[styles.dish, shadow(1)]}>
            <Pressy onPress={() => router.push(`/shop/${d.merchant_id}`)} haptic={false} scaleTo={0.97}>
              <Img src={d.image} seed={d.id} style={{ height: 96, borderTopLeftRadius: R.lg, borderTopRightRadius: R.lg }} />
              <View style={styles.waitTag}><WaitBadge level={d.wait_minutes <= 10 ? 'fast' : d.wait_minutes <= 20 ? 'normal' : 'busy'} minutes={d.wait_minutes} compact /></View>
            </Pressy>
            <View style={{ padding: 10, gap: 3, flex: 1 }}>
              <T v="title" numberOfLines={1} style={{ fontSize: 14 }}>{d.name}</T>
              <T v="caption" numberOfLines={1}>{d.merchant_name}</T>
              {!!d.reason && <T v="caption" color={C.ink} numberOfLines={2} style={{ fontSize: 11 }}>💡 {d.reason}</T>}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 'auto', paddingTop: 4 }}>
                <T style={{ ...font(800, true), fontSize: 17, color: C.tomato }}>¥{yuan(d.price_cents)}</T>
                {d.sold_out ? <T v="caption">已售罄</T> : added.has(d.id) ? (
                  <Animated.View entering={ZoomIn} style={[styles.addBtn, { backgroundColor: C.basil }]}><Ionicons name="checkmark" size={16} color="#fff" /></Animated.View>
                ) : (
                  <Pressy dataSet={{ demo: `ai-dish-add-${d.id}` }} onPress={() => onAdd(d)} scaleTo={0.85} style={styles.addBtn}>
                    <Ionicons name="add" size={18} color="#fff" />
                  </Pressy>
                )}
              </View>
            </View>
          </Animated.View>
        ))}
      </ScrollView>
    </View>
  );
}

export function ShopWaits({ part }: { part: Extract<Part, { kind: 'shops' }> }) {
  return (
    <View dataSet={{ demo: 'ai-shops' }} style={[styles.shops, shadow(1)]}>
      {part.shops.map((s, i) => (
        <Pressy key={s.id} onPress={() => router.push(`/shop/${s.id}`)} haptic={false} style={[styles.shopRow, i > 0 && { borderTopWidth: 1, borderTopColor: C.line }]}>
          <T style={{ fontSize: 18 }}>{s.logo}</T>
          <T v="title" numberOfLines={1} style={{ flex: 1, fontSize: 13.5 }}>{s.name}</T>
          <WaitBadge level={s.is_open ? s.wait_level : 'closed'} minutes={s.wait_minutes} queue={s.queue_length} />
        </Pressy>
      ))}
    </View>
  );
}

export function CartCard({ part }: { part: Extract<Part, { kind: 'cart' }> }) {
  return (
    <Animated.View entering={ZoomIn.springify().damping(13)} dataSet={{ demo: 'ai-cart' }} style={[styles.cart, shadow(1)]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 }}>
        <Ionicons name="checkmark-circle" size={18} color={C.basil} />
        <T style={{ ...font(900), fontSize: 14, color: C.basil }}>已加入购物车</T>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Img src={part.dish.image} seed={part.dish.id} style={{ width: 52, height: 52, borderRadius: 14 }} />
        <View style={{ flex: 1 }}>
          <T v="title" numberOfLines={1}>{part.dish.name} × {part.qty}</T>
          <T v="caption" numberOfLines={1}>{part.options_text || '默认规格'} · {part.dish.merchant_name}</T>
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12, gap: 8 }}>
        <View style={{ flex: 1 }}>
          <T v="caption">该店小计 · 购物车共 {part.cart_count} 件</T>
          <T style={{ ...font(800, true), fontSize: 18, color: C.charcoal }}>¥{yuan(part.shop_subtotal_cents)}</T>
        </View>
        <Button title="去结算" small icon="arrow-forward" demo="ai-checkout" onPress={() => router.push(`/checkout/${part.merchant_id}`)} />
      </View>
    </Animated.View>
  );
}

function Dot({ i }: { i: number }) {
  const y = useSharedValue(0);
  useEffect(() => {
    y.set(withDelay(i * 140, withRepeat(withSequence(withTiming(-5, { duration: 280 }), withTiming(0, { duration: 280 })), -1)));
  }, [y, i]);
  const anim = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return <Animated.View style={[{ width: 7, height: 7, borderRadius: 4, backgroundColor: C.tomato }, anim]} />;
}

/** "思考中 · 12s" — local models can be slow when the GPU is shared. */
export function Thinking({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.max(0, Math.round((now - since) / 1000));
  return (
    <Animated.View entering={FadeIn} dataSet={{ demo: 'ai-thinking' }} style={styles.thinking}>
      <View style={{ flexDirection: 'row', gap: 4 }}>{[0, 1, 2].map((i) => <Dot key={i} i={i} />)}</View>
      <T v="caption">{s < 8 ? '思考中…' : s < 25 ? `本地模型思考中 · ${s}s` : `稍等，GPU 有点忙 · ${s}s`}</T>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  tool: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', backgroundColor: C.saffronSoft, borderRadius: R.pill, paddingHorizontal: 10, paddingVertical: 5 },
  dish: { width: 190, backgroundColor: C.card, borderRadius: R.lg },
  waitTag: { position: 'absolute', left: 6, bottom: 6 },
  addBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: C.tomato, alignItems: 'center', justifyContent: 'center' },
  shops: { backgroundColor: C.card, borderRadius: R.lg, paddingHorizontal: 12 },
  shopRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10 },
  cart: { backgroundColor: C.card, borderRadius: R.lg, padding: 14, borderWidth: 1.5, borderColor: C.basilSoft },
  thinking: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.card, alignSelf: 'flex-start', borderRadius: R.lg, paddingHorizontal: 14, paddingVertical: 10 },
});
