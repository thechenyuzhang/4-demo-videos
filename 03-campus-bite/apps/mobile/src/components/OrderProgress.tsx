import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, ZoomIn, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { hhmm } from '@/lib/format';
import { C, R, font, shadow } from '@/lib/theme';
import type { Order, OrderStatus } from '@/lib/types';
import { T } from './T';

const steps: { key: OrderStatus; label: string; emoji: string }[] = [
  { key: 'placed', label: '已下单', emoji: '🧾' },
  { key: 'accepted', label: '已接单', emoji: '👨‍🍳' },
  { key: 'preparing', label: '制作中', emoji: '🍳' },
  { key: 'ready', label: '待取餐', emoji: '🛎️' },
];
const rank: Record<OrderStatus, number> = { placed: 0, accepted: 1, preparing: 2, ready: 3, completed: 4, rejected: -1, cancelled: -1 };

export const heroText: Record<OrderStatus, { title: string; emoji: string; colors: [string, string] }> = {
  placed: { title: '等待商家接单', emoji: '🧾', colors: ['#FFB020', '#FF8A3D'] },
  accepted: { title: '商家已接单', emoji: '👨‍🍳', colors: ['#FF8A3D', '#FF5A36'] },
  preparing: { title: '正在火速制作', emoji: '🍳', colors: ['#FF5A36', '#E8401C'] },
  ready: { title: '出餐啦，快来取！', emoji: '🛎️', colors: ['#3BB273', '#2F9E44'] },
  completed: { title: '已取餐，用餐愉快', emoji: '🎉', colors: ['#5B8DEF', '#7B61FF'] },
  rejected: { title: '商家已拒单', emoji: '😢', colors: ['#9A8F86', '#7A6F66'] },
  cancelled: { title: '订单已取消', emoji: '🫥', colors: ['#9A8F86', '#7A6F66'] },
};

function useCountdown(target: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!target) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [target]);
  if (!target) return null;
  return Math.max(0, Math.round((new Date(target).getTime() - now) / 1000));
}

function Steam({ delay }: { delay: number }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.set(withDelay(delay, withRepeat(withTiming(1, { duration: 1400, easing: Easing.out(Easing.quad) }), -1)));
  }, [v, delay]);
  const s = useAnimatedStyle(() => ({ opacity: 0.8 * (1 - v.value), transform: [{ translateY: -24 * v.value }, { scale: 0.6 + v.value * 0.6 }] }));
  return <Animated.Text style={[{ position: 'absolute', top: -6, left: 10 + delay / 40, fontSize: 16 }, s]}>💨</Animated.Text>;
}

/** Animated status hero: bouncing emoji, live ETA countdown, queue position and a 4-step progress rail. */
export function OrderProgress({ order }: { order: Order }) {
  const r = rank[order.status];
  const h = heroText[order.status];
  const fill = useSharedValue(0);
  const bob = useSharedValue(0);
  const secs = useCountdown(['placed', 'accepted', 'preparing'].includes(order.status) ? order.estimated_ready_at : null);

  useEffect(() => {
    fill.set(withSpring(Math.max(0, Math.min(r, 3)) / 3, { damping: 14, stiffness: 90 }));
  }, [r, fill]);
  useEffect(() => {
    if (order.status === 'ready') bob.set(withRepeat(withSequence(withTiming(-14, { duration: 90 }), withTiming(14, { duration: 90 }), withTiming(0, { duration: 90 }), withDelay(900, withTiming(0, { duration: 1 }))), -1));
    else if (order.status === 'preparing') bob.set(withRepeat(withSequence(withTiming(-8, { duration: 380 }), withTiming(8, { duration: 380 })), -1, true));
    else bob.set(withRepeat(withSequence(withTiming(-5, { duration: 700 }), withTiming(0, { duration: 700 })), -1));
  }, [order.status, bob]);
  const fillStyle = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));
  const emojiStyle = useAnimatedStyle(() =>
    order.status === 'placed' || order.status === 'accepted' || order.status === 'completed'
      ? { transform: [{ translateY: bob.value }] }
      : { transform: [{ rotate: `${bob.value}deg` }] },
  );

  const active = r >= 0 && r < 4;
  const ahead = Math.max(0, order.queue_position - 1);
  let sub = '';
  if (order.status === 'placed') sub = '商家通常 1 分钟内接单';
  if (order.status === 'accepted') sub = ahead > 0 ? `前面还有 ${ahead} 单，马上轮到你` : '下一单就是你的！';
  if (order.status === 'preparing') sub = '后厨火力全开中，香味已经飘出来了';
  if (order.status === 'ready') sub = `凭取餐码到 ${order.merchant_location}`;
  if (order.status === 'completed') sub = `${hhmm(order.completed_at)} 已取餐 · ${order.review ? '感谢你的评价 💛' : '记得来评价哦'}`;
  if (order.status === 'rejected') sub = `${order.reject_reason || '商家暂时无法接单'} · 已退款 ¥${(order.refunded_cents / 100).toFixed(2)}`;
  if (order.status === 'cancelled') sub = `已退款 ¥${(order.refunded_cents / 100).toFixed(2)} 至原支付方式`;

  return (
    <View dataSet={{ demo: 'order-status', state: order.status }} style={[styles.hero, shadow(2)]}>
      <LinearGradient colors={h.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={styles.emojiBubble}>
          {order.status === 'preparing' && <><Steam delay={0} /><Steam delay={500} /><Steam delay={950} /></>}
          <Animated.View key={order.status} entering={ZoomIn.springify().damping(8)}>
            <Animated.Text style={[{ fontSize: 40 }, emojiStyle]}>{h.emoji}</Animated.Text>
          </Animated.View>
        </View>
        <View style={{ flex: 1 }}>
          <Animated.Text key={order.status + 't'} entering={ZoomIn.springify().damping(14)} style={[{ ...font(900), fontSize: 22, color: '#fff', lineHeight: 28 }]}>{h.title}</Animated.Text>
          <T style={{ ...font(700), fontSize: 12.5, color: 'rgba(255,255,255,0.92)', marginTop: 2 }} numberOfLines={2}>{sub}</T>
        </View>
      </View>

      {active && (
        <View style={styles.etaRow}>
          <View style={{ flex: 1 }}>
            <T style={styles.etaLabel}>{order.status === 'ready' ? '出餐时间' : order.pickup_at ? '预约取餐' : '预计出餐'}</T>
            <T style={styles.etaValue} dataSet={{ demo: 'eta' }}>
              {order.status === 'ready' ? hhmm(order.ready_at) : order.pickup_at ? hhmm(order.pickup_at) : hhmm(order.estimated_ready_at)}
            </T>
          </View>
          {order.status === 'ready' && (
            <View style={{ flex: 1.4 }}>
              <T style={styles.etaLabel}>取餐地点</T>
              <T style={[styles.etaValue, { ...font(900), fontSize: 15, lineHeight: 30 }]} numberOfLines={1}>{order.merchant_location}</T>
            </View>
          )}
          {secs != null && order.status !== 'ready' && (
            <View style={{ flex: 1 }}>
              <T style={styles.etaLabel}>倒计时</T>
              <T style={styles.etaValue} dataSet={{ demo: 'countdown' }}>{secs > 0 ? `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}` : '马上好'}</T>
            </View>
          )}
          {order.status !== 'ready' && order.queue_total > 0 && (
            <View style={{ flex: 1 }}>
              <T style={styles.etaLabel}>排队</T>
              <T style={styles.etaValue} dataSet={{ demo: 'queue' }}>{order.queue_position}<T style={{ ...font(700), fontSize: 13, color: 'rgba(255,255,255,0.8)' }}> / {order.queue_total}</T></T>
            </View>
          )}
        </View>
      )}

      {r >= 0 && (
        <View style={{ marginTop: 16 }}>
          <View style={styles.rail}>
            <Animated.View style={[styles.railFill, fillStyle]} />
          </View>
          <View style={styles.nodes}>
            {steps.map((s, i) => {
              const done = r >= i;
              const current = r === i;
              return (
                <View key={s.key} style={{ alignItems: 'center', width: 64 }}>
                  <View style={[styles.node, done && styles.nodeOn, current && styles.nodeCurrent]}>
                    {done ? <T style={{ fontSize: current ? 14 : 11 }}>{current ? s.emoji : '✓'}</T> : null}
                  </View>
                  <T style={{ ...font(done ? 900 : 700), fontSize: 11, color: done ? '#fff' : 'rgba(255,255,255,0.6)', marginTop: 4 }}>{s.label}</T>
                </View>
              );
            })}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: R.xxl, padding: 18, overflow: 'hidden' },
  emojiBubble: { width: 68, height: 68, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' },
  etaRow: { flexDirection: 'row', marginTop: 16, backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: R.lg, padding: 12 },
  etaLabel: { ...font(700), fontSize: 11, color: 'rgba(255,255,255,0.8)' },
  etaValue: { ...font(800, true), fontSize: 24, color: '#fff', lineHeight: 30 },
  rail: { position: 'absolute', top: 11, left: 32, right: 32, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.3)', overflow: 'hidden' },
  railFill: { height: 4, borderRadius: 2, backgroundColor: '#fff' },
  nodes: { flexDirection: 'row', justifyContent: 'space-between' },
  node: { width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(255,255,255,0.3)', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  nodeOn: { backgroundColor: '#fff' },
  nodeCurrent: { borderColor: C.saffron, transform: [{ scale: 1.15 }] },
});
