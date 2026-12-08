import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming, interpolateColor, ZoomIn } from 'react-native-reanimated';

import { sales } from '@/lib/format';
import { C, R, font } from '@/lib/theme';
import type { Dish } from '@/lib/types';
import { Img } from './Img';
import { Pressy } from './Pressy';
import { Stepper } from './Stepper';
import { T } from './T';
import { Price, Tag } from './ui';

/** One dish in the menu. Flashes when its price / stock changes live from the merchant console. */
export function DishRow({ dish, qty, onAdd, onMinus, onOpen }: { dish: Dish; qty: number; onAdd: () => void; onMinus: () => void; onOpen: () => void }) {
  const prev = useRef({ price: dish.price_cents, sold: dish.is_sold_out });
  const flash = useSharedValue(0);
  const [label, setLabel] = useState('');
  useEffect(() => {
    const p = prev.current;
    if (p.price === dish.price_cents && p.sold === dish.is_sold_out) return;
    const kind = p.sold !== dish.is_sold_out ? (dish.is_sold_out ? '刚刚售罄' : '恢复供应') : dish.price_cents < p.price ? '刚刚降价' : '刚刚调价';
    prev.current = { price: dish.price_cents, sold: dish.is_sold_out };
    flash.set(withSequence(withTiming(1, { duration: 220 }), withDelay(1600, withTiming(0, { duration: 900 }))));
    const show = setTimeout(() => setLabel(kind), 0);
    const hide = setTimeout(() => setLabel(''), 4000);
    return () => {
      clearTimeout(show);
      clearTimeout(hide);
    };
  }, [dish.price_cents, dish.is_sold_out, flash]);
  const bg = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(flash.value, [0, 1], ['rgba(255,176,32,0)', 'rgba(255,176,32,0.28)']) }));

  return (
    <Animated.View dataSet={{ demo: `dish-${dish.id}`, price: dish.price_cents, soldout: dish.is_sold_out ? 'true' : 'false' }} style={[styles.row, bg]}>
      <Pressy onPress={onOpen} scaleTo={0.97} haptic={false} style={{ flexDirection: 'row', flex: 1, gap: 12 }}>
        <View>
          <Img src={dish.image} seed={dish.id} style={styles.img} />
          {dish.is_sold_out && <View style={styles.sold}><T style={{ ...font(900), fontSize: 13, color: '#fff' }}>已售罄</T></View>}
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <T v="title" numberOfLines={1} color={dish.is_sold_out ? C.muted : C.charcoal}>{dish.name}</T>
          <T v="small" numberOfLines={1} style={{ fontSize: 11.5 }}>{dish.description}</T>
          <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap' }}>
            {dish.tags.slice(0, 2).map((t) => <Tag key={t} label={t} />)}
            {dish.spicy > 0 && <Tag label={'🌶'.repeat(Math.min(dish.spicy, 3))} color={C.tomato} bg="#FFF0EA" />}
          </View>
          <T v="caption" style={{ fontSize: 10.5 }}>月售 {sales(dish.monthly_sales)}</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 'auto' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 }}>
              <Price cents={dish.price_cents} original={label ? null : dish.original_price_cents} size={18} color={dish.is_sold_out ? C.muted : C.tomato} />
              {!!label && <Animated.View key={label + dish.price_cents} entering={ZoomIn.springify()} dataSet={{ demo: `dish-${dish.id}-changed` }} style={styles.changed}><T style={{ ...font(800), fontSize: 10, color: '#B87500' }}>{label}</T></Animated.View>}
            </View>
            {dish.is_sold_out ? (
              <View style={styles.soldBtn}><T v="caption">明日再来</T></View>
            ) : dish.options.length > 0 ? (
              <Pressy dataSet={{ demo: `dish-${dish.id}-plus` }} onPress={onOpen} scaleTo={0.88} style={styles.specBtn}>
                <T style={{ ...font(800), fontSize: 12, color: '#fff' }}>选规格</T>
                {qty > 0 && <View style={styles.qtyDot}><T style={{ ...font(900), fontSize: 10, color: C.tomato }}>{qty}</T></View>}
              </Pressy>
            ) : (
              <Stepper qty={qty} demo={`dish-${dish.id}`} onChange={(n) => (n > qty ? onAdd() : onMinus())} />
            )}
          </View>
        </View>
      </Pressy>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', paddingVertical: 10, paddingHorizontal: 10, borderRadius: R.lg, marginHorizontal: 8 },
  img: { width: 92, height: 92, borderRadius: R.md },
  sold: { ...StyleSheet.absoluteFill, borderRadius: R.md, backgroundColor: 'rgba(42,37,34,0.55)', alignItems: 'center', justifyContent: 'center' },
  specBtn: { backgroundColor: C.tomato, borderRadius: R.pill, paddingHorizontal: 12, height: 28, alignItems: 'center', justifyContent: 'center', flexDirection: 'row' },
  qtyDot: { position: 'absolute', top: -7, right: -5, minWidth: 17, height: 17, borderRadius: 9, backgroundColor: '#fff', borderWidth: 1.5, borderColor: C.tomato, alignItems: 'center', justifyContent: 'center' },
  soldBtn: { backgroundColor: '#F1ECE7', borderRadius: R.pill, paddingHorizontal: 10, height: 26, justifyContent: 'center' },
  changed: { backgroundColor: C.saffronSoft, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1 },
});
