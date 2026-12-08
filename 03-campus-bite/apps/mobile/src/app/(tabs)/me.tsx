import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Img } from '@/components/Img';
import { Pressy } from '@/components/Pressy';
import { Sheet } from '@/components/Sheet';
import { T } from '@/components/T';
import { Button, Section, WaitBadge } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { API_URL } from '@/lib/config';
import { dateLabel, money, yuan } from '@/lib/format';
import { useCoupons, useFavorites, useProfile, useWallet } from '@/lib/queries';
import { useConnection } from '@/lib/realtime';
import { C, R, font, shadow } from '@/lib/theme';
import { useToast } from '@/lib/toast';

const amounts = [2000, 5000, 10000, 20000];

export default function Me() {
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuth();
  const profile = useProfile();
  const wallet = useWallet();
  const coupons = useCoupons();
  const favorites = useFavorites();
  const { connected } = useConnection();
  const qc = useQueryClient();
  const toast = useToast();
  const [topup, setTopup] = useState(false);
  const [amount, setAmount] = useState(5000);
  const [busy, setBusy] = useState(false);
  const u = profile.data?.user ?? user;
  const balance = wallet.data?.balance_cents ?? u?.balance_cents ?? 0;
  const usable = (coupons.data ?? []).filter((c) => !c.used_at);

  const doTopup = async () => {
    setBusy(true);
    try {
      await api.post('/me/wallet/topup', { amount_cents: amount });
      qc.invalidateQueries({ queryKey: ['wallet'] });
      qc.invalidateQueries({ queryKey: ['profile'] });
      setTopup(false);
      toast({ title: `充值成功 +¥${yuan(amount)}`, message: '校园卡余额已更新', emoji: '💳', tone: 'success' });
    } catch (e) {
      toast({ title: '充值失败', message: errorMessage(e), tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.cream }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 30 }} showsVerticalScrollIndicator={false}>
        <LinearGradient colors={[C.tomato, '#FF8A3D']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.head, { paddingTop: insets.top + 18 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <Animated.View entering={ZoomIn.springify()} style={styles.avatar}><T style={{ fontSize: 34 }}>{u?.avatar ?? '🙂'}</T></Animated.View>
            <View style={{ flex: 1 }}>
              <T style={{ ...font(900), fontSize: 22, color: '#fff' }} dataSet={{ demo: 'me-name' }}>{u?.name}</T>
              <T style={{ ...font(700), fontSize: 12.5, color: 'rgba(255,255,255,0.9)' }}>{u?.college}</T>
              <T style={{ ...font(700), fontSize: 12, color: 'rgba(255,255,255,0.75)' }}>学号 {u?.username}</T>
            </View>
          </View>
          <View style={styles.stats}>
            {[
              ['订单', profile.data?.stats.orders],
              ['优惠券', profile.data?.stats.coupons],
              ['收藏', profile.data?.stats.favorites],
            ].map(([k, v]) => (
              <View key={k as string} style={{ alignItems: 'center', flex: 1 }}>
                <T style={{ ...font(800, true), fontSize: 20, color: '#fff' }}>{v ?? '-'}</T>
                <T style={{ ...font(700), fontSize: 11.5, color: 'rgba(255,255,255,0.85)' }}>{k}</T>
              </View>
            ))}
          </View>
        </LinearGradient>

        <Animated.View entering={FadeInDown.springify()} style={[styles.cardWrap, shadow(3)]}>
          <LinearGradient colors={['#2A2522', '#4A3428']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <T style={{ ...font(800), fontSize: 13, color: 'rgba(255,255,255,0.7)', flex: 1 }}>🎓 校园一卡通余额</T>
            <View style={styles.chipGold} />
          </View>
          <T style={{ ...font(800, true), fontSize: 36, color: '#fff', lineHeight: 44, marginTop: 6 }} dataSet={{ demo: 'balance' }}>¥{money(balance)}</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6 }}>
            <T style={{ ...font(700), fontSize: 11.5, color: 'rgba(255,255,255,0.6)', flex: 1 }}>NO. {u?.username} · 食堂窗口通用</T>
            <Button title="充值" small icon="add-circle" demo="topup" onPress={() => setTopup(true)} style={{ height: 34 }} />
          </View>
        </Animated.View>

        <Section title="我的优惠券" right={<T v="caption">{usable.length} 张可用</T>}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 18, gap: 10 }}>
            {usable.map((c) => (
              <View key={c.id} style={[styles.coupon, shadow(1)]}>
                <View style={styles.couponLeft}>
                  <T style={{ ...font(800, true), fontSize: 22, color: '#fff' }}>¥{yuan(c.discount_cents)}</T>
                  <T style={{ ...font(700), fontSize: 9.5, color: 'rgba(255,255,255,0.9)' }}>{c.min_spend_cents ? `满${yuan(c.min_spend_cents)}` : '无门槛'}</T>
                </View>
                <View style={{ padding: 10, flex: 1 }}>
                  <T v="title" style={{ fontSize: 13 }} numberOfLines={1}>{c.title}</T>
                  <T v="caption" numberOfLines={1}>{c.merchant_name || '全场通用'}</T>
                  <T v="caption" style={{ fontSize: 10 }}>至 {c.valid_until.slice(5, 10)}</T>
                </View>
              </View>
            ))}
          </ScrollView>
        </Section>

        <Section title="收藏的窗口">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 18, gap: 10 }}>
            {(favorites.data ?? []).map((s) => (
              <Pressy key={s.id} dataSet={{ demo: `fav-${s.id}` }} onPress={() => router.push(`/shop/${s.id}`)} scaleTo={0.95} style={[styles.fav, shadow(1)]}>
                <Img src={s.banner} seed={s.id} emoji={s.logo} style={{ height: 70, borderTopLeftRadius: R.lg, borderTopRightRadius: R.lg }} />
                <View style={{ padding: 10, gap: 4 }}>
                  <T v="title" style={{ fontSize: 13 }} numberOfLines={1}>{s.name}</T>
                  <WaitBadge level={s.is_open ? s.wait_level : 'closed'} minutes={s.wait_minutes} compact />
                </View>
              </Pressy>
            ))}
          </ScrollView>
        </Section>

        <Section title="校园卡账单">
          <View style={[styles.list, shadow(1)]}>
            {(wallet.data?.transactions ?? []).slice(0, 6).map((t, i) => (
              <View key={t.id} style={[styles.txn, i > 0 && { borderTopWidth: 1, borderTopColor: C.line }]}>
                <View style={[styles.txnIcon, { backgroundColor: t.kind === 'pay' ? C.tomatoSoft : C.basilSoft }]}>
                  <Ionicons name={t.kind === 'pay' ? 'restaurant' : t.kind === 'refund' ? 'return-down-back' : 'wallet'} size={15} color={t.kind === 'pay' ? C.tomato : C.basil} />
                </View>
                <View style={{ flex: 1 }}>
                  <T v="title" style={{ fontSize: 13.5 }} numberOfLines={1}>{t.kind === 'topup' ? '校园卡充值' : t.kind === 'refund' ? `退款 · ${t.title}` : t.title}</T>
                  <T v="caption">{dateLabel(t.created_at)}</T>
                </View>
                <T style={{ ...font(800, true), fontSize: 15, color: t.amount_cents > 0 ? C.basil : C.charcoal }}>{t.amount_cents > 0 ? '+' : '-'}¥{yuan(Math.abs(t.amount_cents))}</T>
              </View>
            ))}
          </View>
        </Section>

        <Section title="设置">
          <View style={[styles.list, shadow(1)]}>
            <View style={styles.txn}>
              <Ionicons name="pulse" size={18} color={connected ? C.basil : C.muted} />
              <T v="body" style={{ flex: 1 }}>实时连接</T>
              <T v="caption" color={connected ? C.basil : C.muted}>{connected ? '已连接 WebSocket' : '重连中…'}</T>
            </View>
            <View style={[styles.txn, { borderTopWidth: 1, borderTopColor: C.line }]}>
              <Ionicons name="server-outline" size={18} color={C.muted} />
              <T v="body" style={{ flex: 1 }}>服务地址</T>
              <T v="caption" numberOfLines={1}>{API_URL.replace(/^https?:\/\//, '')}</T>
            </View>
            <Pressy dataSet={{ demo: 'logout' }} onPress={() => { logout(); qc.clear(); }} haptic={false} style={[styles.txn, { borderTopWidth: 1, borderTopColor: C.line }]}>
              <Ionicons name="log-out-outline" size={18} color={C.tomato} />
              <T v="body" color={C.tomato} style={{ flex: 1 }}>退出登录</T>
            </Pressy>
          </View>
        </Section>
      </ScrollView>

      <Sheet open={topup} onClose={() => setTopup(false)} demo="topup-sheet" footer={
        <Button title={`确认充值 ¥${yuan(amount)}`} demo="topup-confirm" loading={busy} onPress={doTopup} />
      }>
        <T v="h3">校园卡充值</T>
        <T v="small" style={{ marginTop: 4 }}>演示环境：模拟银行卡转入，不会产生真实扣款</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 }}>
          {amounts.map((a) => (
            <Pressy key={a} dataSet={{ demo: `topup-${a / 100}`, active: amount === a ? 'true' : 'false' }} onPress={() => setAmount(a)} scaleTo={0.92}
              style={[styles.amount, amount === a && { borderColor: C.tomato, backgroundColor: C.tomatoSoft }]}>
              <T style={{ ...font(800, true), fontSize: 22, color: amount === a ? C.tomato : C.charcoal }}>¥{a / 100}</T>
            </Pressy>
          ))}
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { paddingHorizontal: 20, paddingBottom: 56, borderBottomLeftRadius: 32, borderBottomRightRadius: 32 },
  avatar: { width: 64, height: 64, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.95)', alignItems: 'center', justifyContent: 'center' },
  stats: { flexDirection: 'row', marginTop: 18 },
  cardWrap: { marginHorizontal: 18, marginTop: -40, borderRadius: R.xl, padding: 18, overflow: 'hidden' },
  chipGold: { width: 34, height: 24, borderRadius: 6, backgroundColor: C.saffron },
  coupon: { flexDirection: 'row', width: 200, backgroundColor: C.card, borderRadius: R.lg, overflow: 'hidden' },
  couponLeft: { width: 70, backgroundColor: C.tomato, alignItems: 'center', justifyContent: 'center' },
  fav: { width: 150, backgroundColor: C.card, borderRadius: R.lg },
  list: { marginHorizontal: 18, backgroundColor: C.card, borderRadius: R.xl, paddingHorizontal: 14 },
  txn: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  txnIcon: { width: 32, height: 32, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  amount: { width: '47%', height: 64, borderRadius: R.lg, backgroundColor: C.card, borderWidth: 1.5, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
});
