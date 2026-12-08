import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Img } from '@/components/Img';
import { PayOverlay } from '@/components/PayOverlay';
import { Pressy } from '@/components/Pressy';
import { Sheet } from '@/components/Sheet';
import { T } from '@/components/T';
import { Button, Card, Divider, Empty, Loading, Page, TopBar, WaitBadge } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { money, yuan } from '@/lib/format';
import { useCheckout } from '@/lib/queries';
import { C, R, font, shadow } from '@/lib/theme';
import { useToast } from '@/lib/toast';
import type { Order } from '@/lib/types';

const notePresets = ['不要香菜', '少放辣', '多加饭', '不要餐具'];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function CheckoutScreen() {
  const { merchantId } = useLocalSearchParams<{ merchantId: string }>();
  const mid = Number(merchantId);
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const toast = useToast();
  const { user } = useAuth();
  const q = useCheckout(mid);
  const [slot, setSlot] = useState('');
  const [couponId, setCouponId] = useState<number | null | undefined>(undefined);
  const [couponOpen, setCouponOpen] = useState(false);
  const [note, setNote] = useState('');
  const [method, setMethod] = useState<'campus_card' | 'qr'>('campus_card');
  const [phase, setPhase] = useState<'idle' | 'paying' | 'done'>('idle');

  const data = q.data;
  const chosen = couponId === undefined ? data?.best_coupon_id ?? null : couponId;
  const coupon = data?.coupons.find((c) => c.id === chosen && c.applicable);
  const subtotal = data?.group.subtotal_cents ?? 0;
  const discount = coupon ? Math.min(coupon.discount_cents, subtotal) : 0;
  const total = subtotal - discount;
  const lowBalance = (data?.balance_cents ?? 0) < total;

  useEffect(() => {
    if (lowBalance && method === 'campus_card' && data) {
      const t = setTimeout(() => setMethod('qr'), 0);
      return () => clearTimeout(t);
    }
  }, [lowBalance, method, data]);

  const applicable = useMemo(() => (data?.coupons ?? []).filter((c) => c.applicable).length, [data]);

  const place = async () => {
    if (!data) return;
    setPhase('paying');
    try {
      const [order] = await Promise.all([
        api.post<Order>('/orders', { merchant_id: mid, pickup_at: slot, user_coupon_id: coupon?.id ?? null, payment_method: method, note: note.trim() }),
        sleep(1700),
      ]);
      setPhase('done');
      qc.setQueryData(['order', order.id], order);
      qc.invalidateQueries({ queryKey: ['cart'] });
      qc.invalidateQueries({ queryKey: ['orders'] });
      qc.invalidateQueries({ queryKey: ['profile'] });
      qc.invalidateQueries({ queryKey: ['coupons'] });
      await sleep(900);
      router.replace(`/order/${order.id}`);
    } catch (e) {
      setPhase('idle');
      toast({ title: '下单失败', message: errorMessage(e), tone: 'error' });
      q.refetch();
    }
  };

  if (q.isLoading) return <Page><TopBar title="确认订单" /><Loading /></Page>;
  if (!data || data.group.lines.length === 0) {
    return (
      <Page>
        <TopBar title="确认订单" />
        <Empty emoji="🧺" title={q.error ? errorMessage(q.error) : '购物车空空的'} action={<Button title="回去点菜" small onPress={() => router.back()} />} />
      </Page>
    );
  }
  const m = data.merchant;

  return (
    <Page>
      <TopBar title="确认订单" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120, gap: 12 }} showsVerticalScrollIndicator={false}>
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={styles.pickupIcon}><Ionicons name="walk" size={20} color={C.tomato} /></View>
            <View style={{ flex: 1 }}>
              <T v="title" numberOfLines={1}>到店自取 · {m.name}</T>
              <T v="small" numberOfLines={1}>{m.location}</T>
            </View>
            <WaitBadge level={m.is_open ? m.wait_level : 'closed'} minutes={m.wait_minutes} compact />
          </View>
          <T v="caption" style={{ marginTop: 14, marginBottom: 8 }}>取餐时间</T>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {data.slots.map((s, i) => {
              const on = slot === s.value;
              return (
                <Pressy key={s.value || 'asap'} dataSet={{ demo: `slot-${i}`, active: on ? 'true' : 'false' }} onPress={() => setSlot(s.value)} scaleTo={0.92}
                  style={[styles.slot, on && styles.slotOn]}>
                  <T style={{ ...font(900), fontSize: 14, color: on ? C.tomato : C.charcoal }}>{s.label}</T>
                  <T style={{ ...font(700), fontSize: 10.5, color: on ? C.tomato : C.muted }}>{i === 0 ? s.hint.replace('预计 ', '约 ') : s.hint}</T>
                </Pressy>
              );
            })}
          </ScrollView>
        </Card>

        <Card>
          {data.group.lines.map((l) => (
            <View key={l.id} style={styles.line}>
              <Img src={l.image} seed={l.dish_id} style={{ width: 50, height: 50, borderRadius: 14 }} />
              <View style={{ flex: 1 }}>
                <T v="title" numberOfLines={1}>{l.name}</T>
                <T v="caption" numberOfLines={1}>{l.options_text || '默认规格'} × {l.qty}</T>
              </View>
              <T style={{ ...font(800, true), fontSize: 15, color: C.charcoal }}>¥{yuan(l.line_total_cents)}</T>
            </View>
          ))}
          <Divider style={{ marginVertical: 10 }} />
          <Pressy dataSet={{ demo: 'coupon-row' }} onPress={() => setCouponOpen(true)} haptic={false} style={styles.row}>
            <View style={styles.couponIcon}><T style={{ ...font(900), fontSize: 11, color: '#fff' }}>券</T></View>
            <T v="body" style={{ flex: 1 }}>优惠券</T>
            {coupon ? <T style={{ ...font(800), fontSize: 14, color: C.tomato }} dataSet={{ demo: 'coupon-applied' }}>{coupon.title} -¥{yuan(discount)}</T> : <T v="small">{applicable > 0 ? `${applicable} 张可用` : '暂无可用'}</T>}
            <Ionicons name="chevron-forward" size={16} color={C.faint} />
          </Pressy>
          <View style={[styles.row, { marginTop: 8 }]}>
            <T v="small" style={{ flex: 1 }}>商品小计</T>
            <T v="small" color={C.ink}>¥{yuan(subtotal)}</T>
          </View>
          <View style={[styles.row, { justifyContent: 'flex-end', marginTop: 6 }]}>
            {discount > 0 && <T v="small" color={C.tomato}>已优惠 ¥{yuan(discount)}　</T>}
            <T v="title">实付 </T>
            <T style={{ ...font(800, true), fontSize: 20, color: C.tomato }}>¥{yuan(total)}</T>
          </View>
        </Card>

        <Card>
          <T v="title" style={{ marginBottom: 8 }}>备注</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
            {notePresets.map((p) => (
              <Pressy key={p} dataSet={{ demo: `note-${p}` }} onPress={() => setNote((n) => (n.includes(p) ? n : (n ? n + '，' : '') + p))} scaleTo={0.9} style={styles.notePreset}>
                <T v="caption" color={C.ink}>{p}</T>
              </Pressy>
            ))}
          </View>
          <TextInput dataSet={{ demo: 'note-input' }} value={note} onChangeText={setNote} placeholder="口味、餐具等要求（选填）" placeholderTextColor={C.faint} style={styles.note} maxLength={60} />
        </Card>

        <Card>
          <T v="title" style={{ marginBottom: 6 }}>支付方式</T>
          {data.payment_methods.map((p) => {
            const on = method === p.key;
            const disabled = p.key === 'campus_card' && lowBalance;
            return (
              <Pressy key={p.key} dataSet={{ demo: `pay-${p.key}`, active: on ? 'true' : 'false' }} disabled={disabled} onPress={() => setMethod(p.key as 'campus_card' | 'qr')} haptic={false}
                style={[styles.payRow, disabled && { opacity: 0.5 }]}>
                <View style={[styles.payIcon, { backgroundColor: p.key === 'campus_card' ? C.tomatoSoft : C.basilSoft }]}>
                  <Ionicons name={p.key === 'campus_card' ? 'card' : 'qr-code'} size={18} color={p.key === 'campus_card' ? C.tomato : C.basil} />
                </View>
                <View style={{ flex: 1 }}>
                  <T v="title">{p.name}</T>
                  <T v="caption">{disabled ? `余额 ¥${money(data.balance_cents)}，不足以支付` : p.hint}</T>
                </View>
                <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={on ? C.tomato : C.faint} />
              </Pressy>
            );
          })}
        </Card>
      </ScrollView>

      <View style={[styles.bottom, shadow(2), { paddingBottom: insets.bottom + 12 }]}>
        <View style={{ flex: 1 }}>
          <T v="caption">合计{discount > 0 ? ` · 已省 ¥${yuan(discount)}` : ''}</T>
          <T style={{ ...font(800, true), fontSize: 26, color: C.tomato, lineHeight: 30 }} dataSet={{ demo: 'checkout-total' }}>¥{yuan(total)}</T>
        </View>
        <Button title={m.is_open ? '提交订单' : '店铺休息中'} demo="place-order" disabled={!m.is_open || phase !== 'idle'} onPress={place} style={{ paddingHorizontal: 30 }} />
      </View>

      <Sheet open={couponOpen} onClose={() => setCouponOpen(false)} demo="coupon-sheet">
        <T v="h3" style={{ marginBottom: 10 }}>选择优惠券</T>
        {data.coupons.map((c) => {
          const on = coupon?.id === c.id;
          return (
            <Pressy key={c.id} dataSet={{ demo: `coupon-${c.id}`, active: on ? 'true' : 'false' }} disabled={!c.applicable} onPress={() => { setCouponId(c.id); setCouponOpen(false); }}
              style={[styles.coupon, !c.applicable && { opacity: 0.5 }, on && { borderColor: C.tomato }]}>
              <View style={styles.couponLeft}>
                <T style={{ ...font(800, true), fontSize: 22, color: '#fff' }}>¥{yuan(c.discount_cents)}</T>
                <T style={{ ...font(700), fontSize: 10, color: 'rgba(255,255,255,0.85)' }}>{c.min_spend_cents > 0 ? `满 ${yuan(c.min_spend_cents)} 可用` : '无门槛'}</T>
              </View>
              <View style={{ flex: 1, padding: 12 }}>
                <T v="title">{c.title}</T>
                <T v="caption" numberOfLines={1}>{c.applicable ? c.description : c.reason}</T>
              </View>
              <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={on ? C.tomato : C.faint} style={{ marginRight: 12 }} />
            </Pressy>
          );
        })}
        <Button title="不使用优惠券" tone="ghost" small demo="coupon-none" onPress={() => { setCouponId(null); setCouponOpen(false); }} style={{ marginTop: 8 }} />
      </Sheet>

      {phase !== 'idle' && <PayOverlay method={method} phase={phase} amount={total} name={user?.name ?? '同学'} />}
    </Page>
  );
}

const styles = StyleSheet.create({
  pickupIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: C.tomatoSoft, alignItems: 'center', justifyContent: 'center' },
  slot: { minWidth: 76, paddingHorizontal: 12, paddingVertical: 8, borderRadius: R.md, backgroundColor: C.cream, borderWidth: 1.5, borderColor: C.cream, alignItems: 'center' },
  slotOn: { backgroundColor: C.tomatoSoft, borderColor: C.tomato },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  couponIcon: { width: 20, height: 20, borderRadius: 6, backgroundColor: C.tomato, alignItems: 'center', justifyContent: 'center' },
  notePreset: { backgroundColor: C.cream, borderRadius: R.pill, paddingHorizontal: 10, paddingVertical: 5 },
  note: { height: 44, borderRadius: R.sm, backgroundColor: C.cream, paddingHorizontal: 12, ...font(700), fontSize: 14, color: C.charcoal, outlineStyle: 'none' } as object,
  payRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  payIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, paddingHorizontal: 18, paddingTop: 12, borderTopLeftRadius: R.xl, borderTopRightRadius: R.xl },
  coupon: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderRadius: R.lg, marginBottom: 10, overflow: 'hidden', borderWidth: 1.5, borderColor: C.line },
  couponLeft: { width: 92, alignSelf: 'stretch', backgroundColor: C.tomato, alignItems: 'center', justifyContent: 'center', paddingVertical: 12 },
});
