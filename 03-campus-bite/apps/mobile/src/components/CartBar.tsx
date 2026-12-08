import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { yuan } from '@/lib/format';
import { useClearCart, useUpdateCartLine } from '@/lib/queries';
import { C, R, font, shadow } from '@/lib/theme';
import type { CartGroup, Shop } from '@/lib/types';
import { Img } from './Img';
import { Pressy } from './Pressy';
import { Sheet } from './Sheet';
import { Stepper } from './Stepper';
import { T } from './T';

/** Floating dark cart pill at the bottom of a shop; bounces when something is added. */
export function CartBar({ shop, group, extra }: { shop: Shop; group?: CartGroup; extra?: { count: number; cents: number } }) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const count = Math.max(0, (group?.count ?? 0) + (extra?.count ?? 0));
  const subtotal = Math.max(0, (group?.subtotal_cents ?? 0) + (extra?.cents ?? 0));
  const bag = useSharedValue(1);
  const prev = useRef(count);
  const update = useUpdateCartLine();
  const clear = useClearCart();
  useEffect(() => {
    if (count > prev.current) bag.set(withSequence(withTiming(1.3, { duration: 110 }), withSpring(1, { damping: 4, stiffness: 240 })));
    prev.current = count;
  }, [count, bag]);
  const bagStyle = useAnimatedStyle(() => ({ transform: [{ scale: bag.value }, { rotate: `${(bag.value - 1) * 40}deg` }] }));
  const canCheckout = count > 0 && shop.is_open;

  return (
    <>
      <Sheet open={open && count > 0} onClose={() => setOpen(false)} demo="mini-cart">
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
          <T v="h3">已选商品</T>
          <Pressy dataSet={{ demo: 'cart-clear' }} onPress={() => { clear.mutate(shop.id); setOpen(false); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="trash-outline" size={15} color={C.muted} />
            <T v="small">清空</T>
          </Pressy>
        </View>
        {group?.lines.map((l) => (
          <View key={l.id} style={styles.line}>
            <Img src={l.image} seed={l.dish_id} style={{ width: 52, height: 52, borderRadius: 14 }} />
            <View style={{ flex: 1 }}>
              <T v="title" numberOfLines={1}>{l.name}</T>
              {!!l.options_text && <T v="caption" numberOfLines={1}>{l.options_text}</T>}
              <T style={{ ...font(800, true), fontSize: 15, color: C.tomato }}>¥{yuan(l.line_total_cents)}</T>
            </View>
            <Stepper qty={l.qty} demo={`mini-${l.id}`} onChange={(n) => update.mutate({ id: l.id, qty: n })} />
          </View>
        ))}
      </Sheet>
      <View pointerEvents="box-none" style={[styles.wrap, { bottom: insets.bottom + 12 }]}>
        <View dataSet={{ demo: 'cart-bar', count }} style={[styles.bar, shadow(3)]}>
          <Pressy dataSet={{ demo: 'cart-bar-open' }} onPress={() => count > 0 && setOpen((o) => !o)} style={{ flexDirection: 'row', alignItems: 'center', flex: 1, gap: 12 }} scaleTo={0.97}>
            <Animated.View style={[styles.bag, count > 0 && { backgroundColor: C.tomato }, bagStyle]}>
              <Ionicons name="bag-handle" size={24} color={count > 0 ? '#fff' : '#8C817A'} />
              {count > 0 && <View style={styles.badge}><T style={{ ...font(900), fontSize: 10.5, color: C.tomato }}>{count}</T></View>}
            </Animated.View>
            <View style={{ flex: 1 }}>
              {count > 0 ? (
                <>
                  <T style={{ ...font(800, true), fontSize: 20, color: '#fff', lineHeight: 24 }} dataSet={{ demo: 'cart-total' }}>¥{yuan(subtotal)}</T>
                  <T style={{ ...font(700), fontSize: 11, color: 'rgba(255,255,255,0.6)' }}>{shop.is_open ? `预计 ${shop.wait_minutes} 分钟后可取` : '店铺休息中，暂不可下单'}</T>
                </>
              ) : (
                <T style={{ ...font(700), fontSize: 13.5, color: 'rgba(255,255,255,0.6)' }}>还没选菜哦～</T>
              )}
            </View>
          </Pressy>
          <Pressy dataSet={{ demo: 'cart-checkout' }} disabled={!canCheckout} onPress={() => router.push(`/checkout/${shop.id}`)} scaleTo={0.92}
            style={[styles.go, !canCheckout && { backgroundColor: '#5A514B' }]}>
            <T style={{ ...font(900), fontSize: 15, color: canCheckout ? '#fff' : 'rgba(255,255,255,0.5)' }}>去结算</T>
          </Pressy>
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 14, right: 14, zIndex: 400 },
  bar: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.charcoal, borderRadius: R.pill, height: 60, paddingLeft: 10, paddingRight: 6 },
  bag: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#3D3531', alignItems: 'center', justifyContent: 'center', marginTop: -18, borderWidth: 3, borderColor: C.charcoal },
  badge: { position: 'absolute', top: -4, right: -4, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  go: { backgroundColor: C.tomato, borderRadius: R.pill, height: 48, paddingHorizontal: 22, justifyContent: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line },
});
