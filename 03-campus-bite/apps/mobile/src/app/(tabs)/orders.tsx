import { router } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Img } from '@/components/Img';
import { Pressy } from '@/components/Pressy';
import { T } from '@/components/T';
import { Button, Empty, Loading } from '@/components/ui';
import { dateLabel, hhmm, yuan } from '@/lib/format';
import { useOrders } from '@/lib/queries';
import { C, R, font, shadow } from '@/lib/theme';
import type { Order, OrderStatus } from '@/lib/types';
import { useReorder } from '@/lib/useReorder';

const statusColor: Record<OrderStatus, [string, string]> = {
  placed: ['#B87500', C.saffronSoft],
  accepted: [C.tomato, C.tomatoSoft],
  preparing: [C.tomato, C.tomatoSoft],
  ready: [C.basil, C.basilSoft],
  completed: [C.muted, '#F1ECE7'],
  rejected: [C.muted, '#F1ECE7'],
  cancelled: [C.muted, '#F1ECE7'],
};
const progress: Partial<Record<OrderStatus, number>> = { placed: 0.12, accepted: 0.38, preparing: 0.68, ready: 1 };

function OrderCard({ o, index }: { o: Order; index: number }) {
  const reorder = useReorder();
  const [fg, bg] = statusColor[o.status];
  const names = o.items.map((i) => i.name);
  const p = progress[o.status];
  return (
    <Animated.View entering={FadeInDown.delay(index * 50).springify().damping(16)} layout={LinearTransition.springify()}>
      <Pressy dataSet={{ demo: `order-card-${o.id}`, status: o.status }} scaleTo={0.98} onPress={() => router.push(`/order/${o.id}`)} style={[styles.card, shadow(1)]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Img src={o.merchant_banner} seed={o.merchant_id} emoji={o.merchant_logo} style={{ width: 40, height: 40, borderRadius: 14 }} />
          <View style={{ flex: 1 }}>
            <T v="title" numberOfLines={1}>{o.merchant_name}</T>
            <T v="caption">{dateLabel(o.created_at)}</T>
          </View>
          <View style={[styles.pill, { backgroundColor: bg }]}><T style={{ ...font(800), fontSize: 12, color: fg }}>{o.status_label}</T></View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12, gap: 8 }}>
          <View style={{ flexDirection: 'row' }}>
            {o.items.slice(0, 3).map((it, i) => (
              <Img key={it.id} src={it.image} seed={it.id} style={[styles.thumb, { marginLeft: i ? -12 : 0, zIndex: 3 - i }]} />
            ))}
          </View>
          <T v="small" numberOfLines={1} style={{ flex: 1 }}>{names.slice(0, 2).join('、')}{names.length > 2 ? ` 等 ${o.item_count} 件` : ` 共 ${o.item_count} 件`}</T>
          <T style={{ ...font(800, true), fontSize: 17, color: C.charcoal }}>¥{yuan(o.total_cents)}</T>
        </View>
        {p != null && (
          <View style={{ marginTop: 12 }}>
            <View style={styles.track}><View style={[styles.fill, { width: `${p * 100}%`, backgroundColor: o.status === 'ready' ? C.basil : C.tomato }]} /></View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
              <T v="caption" color={C.ink}>取餐码 <T style={{ ...font(900), fontSize: 13, color: C.charcoal }}>{o.pickup_code}</T></T>
              <T v="caption">{o.status === 'ready' ? '已出餐，快去取～' : `预计 ${hhmm(o.pickup_at ?? o.estimated_ready_at)} 可取`}</T>
            </View>
          </View>
        )}
        {p == null && (
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
            {o.status === 'completed' && !o.review && <Button title="去评价" small tone="soft" demo={`review-btn-${o.id}`} onPress={() => router.push(`/review/${o.id}`)} />}
            {o.review && <View style={[styles.pill, { backgroundColor: C.saffronSoft, alignSelf: 'center' }]}><T style={{ ...font(800), fontSize: 11.5, color: '#B87500' }}>已评价 {'★'.repeat(o.review.rating)}</T></View>}
            <Button title="再来一单" small tone="ghost" demo={`reorder-${o.id}`} onPress={() => reorder(o)} />
          </View>
        )}
      </Pressy>
    </Animated.View>
  );
}

export default function Orders() {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<'active' | 'history'>('active');
  const active = useOrders('active');
  const history = useOrders('history');
  const q = tab === 'active' ? active : history;

  return (
    <View style={{ flex: 1, backgroundColor: C.cream, paddingTop: insets.top + 10 }}>
      <View style={{ paddingHorizontal: 18 }}>
        <T v="h1">我的订单</T>
        <View style={styles.seg}>
          {(['active', 'history'] as const).map((t) => (
            <Pressy key={t} dataSet={{ demo: `orders-tab-${t}`, active: tab === t ? 'true' : 'false' }} onPress={() => setTab(t)} haptic={false} style={[styles.segItem, tab === t && [styles.segOn, shadow(1)]]}>
              <T style={{ ...font(tab === t ? 900 : 700), fontSize: 14, color: tab === t ? C.charcoal : C.muted }}>
                {t === 'active' ? `进行中${active.data?.length ? ` · ${active.data.length}` : ''}` : '历史订单'}
              </T>
            </Pressy>
          ))}
        </View>
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, paddingTop: 6, paddingBottom: 30 }} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={C.tomato} />}>
        {q.isLoading ? <Loading /> : (q.data ?? []).length === 0 ? (
          <Empty emoji={tab === 'active' ? '🥢' : '📜'} title={tab === 'active' ? '暂时没有进行中的订单' : '还没有历史订单'} hint="饿了吗？去看看今天吃什么"
            action={<Button title="去点餐" small icon="restaurant" onPress={() => router.navigate('/')} />} />
        ) : (q.data ?? []).map((o, i) => <OrderCard key={o.id} o={o} index={i} />)}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  seg: { flexDirection: 'row', backgroundColor: C.cream2, borderRadius: R.pill, padding: 4, marginTop: 12, marginBottom: 8 },
  segItem: { flex: 1, height: 38, borderRadius: R.pill, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: C.card },
  card: { backgroundColor: C.card, borderRadius: R.xl, padding: 14, marginBottom: 12 },
  pill: { borderRadius: R.pill, paddingHorizontal: 10, paddingVertical: 4 },
  thumb: { width: 38, height: 38, borderRadius: 12, borderWidth: 2, borderColor: '#fff' },
  track: { height: 6, borderRadius: 3, backgroundColor: C.cream2, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
});
