import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Img } from '@/components/Img';
import { Pressy } from '@/components/Pressy';
import { Stepper } from '@/components/Stepper';
import { T } from '@/components/T';
import { Button, Empty, Loading, WaitBadge } from '@/components/ui';
import { yuan } from '@/lib/format';
import { useCart, useClearCart, useUpdateCartLine } from '@/lib/queries';
import { C, R, font, shadow } from '@/lib/theme';

export default function CartTab() {
  const insets = useSafeAreaInsets();
  const cart = useCart();
  const update = useUpdateCartLine();
  const clear = useClearCart();
  const groups = cart.data?.groups ?? [];

  return (
    <View style={{ flex: 1, backgroundColor: C.cream, paddingTop: insets.top + 10 }}>
      <View style={{ paddingHorizontal: 18, flexDirection: 'row', alignItems: 'baseline', gap: 8, marginBottom: 6 }}>
        <T v="h1">购物车</T>
        {!!cart.data?.count && <T v="small">共 {cart.data.count} 件 · 按窗口分开结算</T>}
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, paddingTop: 8, paddingBottom: 30, gap: 14 }} showsVerticalScrollIndicator={false}>
        {cart.isLoading ? <Loading /> : groups.length === 0 ? (
          <Empty emoji="🧺" title="购物车还是空的" hint="去挑几样喜欢的吧，或者让 AI 帮你点"
            action={<View style={{ flexDirection: 'row', gap: 10 }}>
              <Button title="去逛逛" small icon="restaurant" onPress={() => router.navigate('/')} />
              <Button title="AI 帮我点" small tone="soft" icon="sparkles" onPress={() => router.push('/assistant')} />
            </View>} />
        ) : groups.map((g, gi) => (
          <Animated.View key={g.merchant_id} entering={FadeInDown.delay(gi * 60).springify()} exiting={FadeOut} layout={LinearTransition.springify()}
            dataSet={{ demo: `cart-group-${g.merchant_id}` }} style={[styles.group, shadow(1)]}>
            <Pressy onPress={() => router.push(`/shop/${g.merchant_id}`)} haptic={false} scaleTo={0.98} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={styles.logo}><T style={{ fontSize: 20 }}>{g.merchant_logo}</T></View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                  <T v="title" numberOfLines={1}>{g.merchant_name}</T>
                  <Ionicons name="chevron-forward" size={14} color={C.faint} />
                </View>
                <T v="caption" numberOfLines={1}>{g.location}</T>
              </View>
              <WaitBadge level={g.is_open ? (g.wait_minutes <= 10 ? 'fast' : g.wait_minutes <= 20 ? 'normal' : 'busy') : 'closed'} minutes={g.wait_minutes} compact />
            </Pressy>
            {g.lines.map((l) => (
              <Animated.View key={l.id} layout={LinearTransition} exiting={FadeOut} style={styles.line}>
                <Img src={l.image} seed={l.dish_id} style={{ width: 64, height: 64, borderRadius: R.md, opacity: l.unavailable ? 0.5 : 1 }} />
                <View style={{ flex: 1, gap: 2 }}>
                  <T v="title" numberOfLines={1} color={l.unavailable ? C.muted : C.charcoal}>{l.name}</T>
                  <T v="caption" numberOfLines={1}>{l.options_text || '默认规格'}</T>
                  {l.unavailable ? <T v="caption" color={C.tomato}>{l.sold_out ? '已售罄，结算时将跳过' : '已下架'}</T> : (
                    <T style={{ ...font(800, true), fontSize: 16, color: C.tomato }}>¥{yuan(l.line_total_cents)}</T>
                  )}
                </View>
                <Stepper qty={l.qty} demo={`cart-line-${l.id}`} onChange={(n) => update.mutate({ id: l.id, qty: n })} />
              </Animated.View>
            ))}
            <View style={styles.foot}>
              <Pressy dataSet={{ demo: `cart-clear-${g.merchant_id}` }} onPress={() => clear.mutate(g.merchant_id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                <Ionicons name="trash-outline" size={14} color={C.muted} /><T v="caption">清空</T>
              </Pressy>
              <View style={{ flex: 1, alignItems: 'flex-end', marginRight: 10 }}>
                <T v="caption">小计</T>
                <T style={{ ...font(800, true), fontSize: 20, color: C.charcoal, lineHeight: 24 }}>¥{yuan(g.subtotal_cents)}</T>
              </View>
              <Button title={g.is_open ? '去结算' : '休息中'} small demo={`cart-checkout-${g.merchant_id}`} disabled={!g.is_open} onPress={() => router.push(`/checkout/${g.merchant_id}`)} style={{ height: 42, paddingHorizontal: 20 }} />
            </View>
          </Animated.View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { backgroundColor: C.card, borderRadius: R.xl, padding: 14 },
  logo: { width: 40, height: 40, borderRadius: 14, backgroundColor: C.cream2, alignItems: 'center', justifyContent: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 14 },
  foot: { flexDirection: 'row', alignItems: 'center', marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: C.line },
});
