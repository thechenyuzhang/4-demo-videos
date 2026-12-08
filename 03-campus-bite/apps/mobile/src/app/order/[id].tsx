import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Img } from '@/components/Img';
import { OrderProgress } from '@/components/OrderProgress';
import { T } from '@/components/T';
import { Button, Card, Divider, Empty, Loading, Page, Stars, TopBar } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { dateLabel, hhmm, yuan } from '@/lib/format';
import { useOrder } from '@/lib/queries';
import { C, R, font } from '@/lib/theme';
import { useToast } from '@/lib/toast';
import type { Order } from '@/lib/types';
import { useReorder } from '@/lib/useReorder';

export default function OrderScreen() {
  const { id: idParam } = useLocalSearchParams<{ id: string }>();
  const id = Number(idParam);
  const q = useOrder(id);
  const qc = useQueryClient();
  const toast = useToast();
  const reorder = useReorder();
  const [busy, setBusy] = useState('');
  const o = q.data;

  const act = async (action: 'cancel' | 'confirm') => {
    setBusy(action);
    try {
      const res = await api.post<Order>(`/orders/${id}/${action}`);
      qc.setQueryData(['order', id], res);
      qc.invalidateQueries({ queryKey: ['orders'] });
      qc.invalidateQueries({ queryKey: ['profile'] });
      toast(action === 'cancel' ? { title: '订单已取消', message: '款项已原路退回', emoji: '↩️', tone: 'info' } : { title: '取餐成功', message: '祝你用餐愉快～', emoji: '😋', tone: 'success' });
    } catch (e) {
      toast({ title: '操作失败', message: errorMessage(e), tone: 'error' });
    } finally {
      setBusy('');
    }
  };

  if (q.isLoading) return <Page><TopBar title="订单详情" /><Loading /></Page>;
  if (!o) return <Page><TopBar title="订单详情" /><Empty emoji="🔍" title="订单不存在" /></Page>;
  const active = ['placed', 'accepted', 'preparing', 'ready'].includes(o.status);

  return (
    <Page>
      <TopBar title="订单详情" onBack={() => (router.canGoBack() ? router.back() : router.replace('/orders'))} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 12 }} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={C.tomato} />}>
        <OrderProgress order={o} />

        {active && (
          <Animated.View entering={FadeInDown.springify()}>
            <Card demo="pickup-card" style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <View style={{ flex: 1 }}>
                <T v="caption">取餐码</T>
                <T style={{ ...font(800, true), fontSize: 40, lineHeight: 46, letterSpacing: 4, color: o.status === 'ready' ? C.basil : C.charcoal }} dataSet={{ demo: 'pickup-code' }}>{o.pickup_code}</T>
                <T v="small" numberOfLines={2}>{o.merchant_location}</T>
                <T v="caption" style={{ marginTop: 4 }}>{o.status === 'ready' ? '出示二维码或报取餐码即可取餐' : '出餐后会第一时间提醒你'}</T>
              </View>
              <View style={[styles.qr, o.status !== 'ready' && { opacity: 0.35 }]}>
                <QRCode value={`campusbite://pickup/${o.order_no}/${o.pickup_code}`} size={92} color={C.charcoal} />
              </View>
            </Card>
          </Animated.View>
        )}

        <View style={{ flexDirection: 'row', gap: 10 }}>
          {o.status === 'placed' && <Button title="取消订单" tone="ghost" demo="order-cancel" loading={busy === 'cancel'} onPress={() => act('cancel')} style={{ flex: 1 }} />}
          {o.status === 'ready' && <Button title="我已取餐" tone="basil" icon="checkmark-circle" demo="order-confirm" loading={busy === 'confirm'} onPress={() => act('confirm')} style={{ flex: 1 }} />}
          {o.status === 'completed' && !o.review && <Button title="评价一下" icon="star" demo="order-review" onPress={() => router.push(`/review/${o.id}`)} style={{ flex: 1 }} />}
          {['completed', 'cancelled', 'rejected'].includes(o.status) && <Button title="再来一单" tone={o.review || o.status !== 'completed' ? 'primary' : 'soft'} icon="refresh" demo="order-reorder" onPress={() => reorder(o)} style={{ flex: 1 }} />}
        </View>

        {o.review && (
          <Card demo="my-review">
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <T v="title" style={{ flex: 1 }}>我的评价</T>
              <Stars value={o.review.rating} size={14} />
            </View>
            {!!o.review.content && <T v="body" style={{ marginTop: 6 }}>{o.review.content}</T>}
            {!!o.review.reply && (
              <View style={styles.reply} dataSet={{ demo: 'merchant-reply' }}>
                <T v="small" color={C.ink}><T v="small" color={C.tomato} style={{ ...font(800) }}>商家回复：</T>{o.review.reply}</T>
              </View>
            )}
          </Card>
        )}

        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 }}>
            <Img src={o.merchant_banner} seed={o.merchant_id} style={{ width: 36, height: 36, borderRadius: 12 }} emoji={o.merchant_logo} />
            <T v="title" style={{ flex: 1 }} dataSet={{ demo: 'order-shop' }} onPress={() => router.push(`/shop/${o.merchant_id}`)}>{o.merchant_name}</T>
            <Ionicons name="chevron-forward" size={16} color={C.faint} />
          </View>
          {o.items.map((it) => (
            <View key={it.id} style={styles.item}>
              <Img src={it.image} seed={it.dish_id ?? it.id} style={{ width: 46, height: 46, borderRadius: 12 }} />
              <View style={{ flex: 1 }}>
                <T v="title" numberOfLines={1}>{it.name}</T>
                <T v="caption" numberOfLines={1}>{it.options_text || '默认规格'} × {it.qty}</T>
              </View>
              <T style={{ ...font(800, true), fontSize: 15 }}>¥{yuan(it.unit_price_cents * it.qty)}</T>
            </View>
          ))}
          <Divider style={{ marginVertical: 10 }} />
          <Row k="商品小计" v={`¥${yuan(o.subtotal_cents)}`} />
          {o.discount_cents > 0 && <Row k="优惠券" v={`-¥${yuan(o.discount_cents)}`} color={C.tomato} />}
          <View style={[styles.kv, { marginTop: 4 }]}>
            <T v="title">实付</T>
            <T style={{ ...font(800, true), fontSize: 20, color: C.tomato }}>¥{yuan(o.total_cents)}</T>
          </View>
        </Card>

        <Card>
          <T v="title" style={{ marginBottom: 10 }}>订单进度</T>
          {[...o.events].reverse().map((e, i) => (
            <View key={i} style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ alignItems: 'center' }}>
                <View style={[styles.dot, i === 0 && { backgroundColor: C.tomato }]} />
                {i < o.events.length - 1 && <View style={styles.vline} />}
              </View>
              <View style={{ flex: 1, paddingBottom: 14 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <T v="title" color={i === 0 ? C.charcoal : C.muted} style={{ fontSize: 14 }}>{e.label}</T>
                  <T v="caption">{hhmm(e.created_at)}</T>
                </View>
                {!!e.note && <T v="small" style={{ marginTop: 2 }}>{e.note}</T>}
              </View>
            </View>
          ))}
        </Card>

        <Card>
          <Row k="订单号" v={o.order_no} />
          <Row k="下单时间" v={dateLabel(o.created_at)} />
          <Row k="取餐方式" v={o.pickup_at ? `预约 ${hhmm(o.pickup_at)} 自取` : '尽快出餐 · 到店自取'} />
          <Row k="支付方式" v={o.payment_method === 'campus_card' ? '校园卡' : '扫码支付'} />
          {!!o.note && <Row k="备注" v={o.note} />}
        </Card>
      </ScrollView>
    </Page>
  );
}

function Row({ k, v, color }: { k: string; v: string; color?: string }) {
  return (
    <View style={styles.kv}>
      <T v="small">{k}</T>
      <T v="small" color={color ?? C.ink} style={{ ...font(700), flexShrink: 1, textAlign: 'right' }}>{v}</T>
    </View>
  );
}

const styles = StyleSheet.create({
  qr: { padding: 8, backgroundColor: '#fff', borderRadius: R.md, borderWidth: 1, borderColor: C.line },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  kv: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4, gap: 12 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.faint, marginTop: 5 },
  vline: { width: 2, flex: 1, backgroundColor: C.line, marginTop: 2 },
  reply: { backgroundColor: C.cream, borderRadius: R.sm, padding: 10, marginTop: 8 },
});
