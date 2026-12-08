import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';
import Animated, { FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CartBar } from '@/components/CartBar';
import { DishRow } from '@/components/DishRow';
import { DishSheet } from '@/components/DishSheet';
import { Img } from '@/components/Img';
import { Pressy } from '@/components/Pressy';
import { T } from '@/components/T';
import { Empty, Loading, RoundIcon, Stars, Tag, WaitBadge } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { dateLabel, distance, sales } from '@/lib/format';
import { useAddToCart, useCart, useMenu, useShop, useShopReviews, useUpdateCartLine } from '@/lib/queries';
import { C, R, font, shadow } from '@/lib/theme';
import { useToast } from '@/lib/toast';
import type { Dish, Review, ReviewSummary, Shop } from '@/lib/types';

function Heart({ on, onPress }: { on: boolean; onPress: () => void }) {
  const s = useSharedValue(1);
  const press = () => {
    s.set(withSequence(withTiming(1.35, { duration: 120 }), withSpring(1, { damping: 4, stiffness: 220 })));
    onPress();
  };
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Pressy dataSet={{ demo: 'favorite', active: on ? 'true' : 'false' }} onPress={press} style={[styles.round, shadow(1)]}>
      <Animated.View style={anim}><Ionicons name={on ? 'heart' : 'heart-outline'} size={21} color={on ? C.tomato : C.charcoal} /></Animated.View>
    </Pressy>
  );
}

function InfoCard({ shop }: { shop: Shop }) {
  return (
    <Animated.View entering={FadeInDown.springify().damping(16)} style={[styles.info, shadow(2)]}>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <View style={styles.logo}><T style={{ fontSize: 30 }}>{shop.logo}</T></View>
        <View style={{ flex: 1 }}>
          <T v="h2" numberOfLines={1}>{shop.name}</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
            <Stars value={shop.rating} />
            <T v="caption" color={C.charcoal}>{shop.rating.toFixed(1)}</T>
            <T v="caption">· {shop.rating_count} 评价 · 月售 {sales(shop.monthly_sales)}</T>
          </View>
        </View>
      </View>
      <View style={styles.metaRow}>
        <View style={{ flex: 1, gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="location-outline" size={13} color={C.muted} />
            <T v="small" numberOfLines={1} style={{ flex: 1 }}>{shop.location} · {distance(shop.distance_m)}</T>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="time-outline" size={13} color={C.muted} />
            <T v="small">{shop.open_time}–{shop.close_time} · 每批 {shop.prep_capacity} 单 · 均 {shop.avg_prep_minutes} 分钟</T>
          </View>
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }}>
        <WaitBadge demo="shop-wait" level={shop.is_open ? shop.wait_level : 'closed'} minutes={shop.wait_minutes} queue={shop.queue_length} />
        {shop.tags.slice(0, 2).map((t) => <Tag key={t} label={t} color={C.ink} bg={C.cream2} />)}
      </View>
      {!!shop.notice && (
        <View style={styles.notice}>
          <T style={{ fontSize: 13 }}>📢</T>
          <T v="small" color={C.ink} numberOfLines={2} style={{ flex: 1 }}>{shop.notice}</T>
        </View>
      )}
      {!shop.is_open && (
        <View style={[styles.notice, { backgroundColor: '#F1ECE7' }]}>
          <T style={{ fontSize: 13 }}>🌙</T>
          <T v="small" color={C.ink} style={{ flex: 1 }} dataSet={{ demo: 'shop-closed' }}>窗口休息中，可以先逛逛菜单～</T>
        </View>
      )}
    </Animated.View>
  );
}

function Reviews({ summary, reviews }: { summary: ReviewSummary; reviews: Review[] }) {
  const max = Math.max(1, ...Object.values(summary.distribution));
  return (
    <View style={{ paddingHorizontal: 18, paddingTop: 6 }}>
      <View style={[styles.sumCard, shadow(1)]}>
        <View style={{ alignItems: 'center', width: 96 }}>
          <T style={{ ...font(800, true), fontSize: 40, lineHeight: 46, color: C.charcoal }}>{summary.average.toFixed(1)}</T>
          <Stars value={summary.average} size={13} />
          <T v="caption" style={{ marginTop: 4 }}>{summary.count} 条评价</T>
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          {[5, 4, 3, 2, 1].map((n) => (
            <View key={n} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <T v="caption" style={{ width: 10 }}>{n}</T>
              <View style={styles.distTrack}><View style={[styles.distFill, { width: `${((summary.distribution[String(n)] ?? 0) / max) * 100}%` }]} /></View>
            </View>
          ))}
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 }}>
        {summary.top_tags.map((t) => <Tag key={t.tag} label={`${t.tag} ${t.count}`} color={['偏咸', '偏油', '等太久'].includes(t.tag) ? C.muted : C.tomato} bg={['偏咸', '偏油', '等太久'].includes(t.tag) ? '#F1ECE7' : C.tomatoSoft} />)}
      </View>
      {reviews.map((r, i) => (
        <Animated.View key={r.id} entering={FadeInDown.delay(i * 40)} dataSet={{ demo: `review-${r.id}` }} style={styles.review}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={styles.avatar}><T style={{ fontSize: 18 }}>{r.user_avatar ?? '🙂'}</T></View>
            <View style={{ flex: 1 }}>
              <T v="title" style={{ fontSize: 13.5 }}>{r.user_name}</T>
              <Stars value={r.rating} size={11} />
            </View>
            <T v="caption">{dateLabel(r.created_at)}</T>
          </View>
          {!!r.content && <T v="body" style={{ marginTop: 8 }}>{r.content}</T>}
          {r.tags.length > 0 && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
              {r.tags.map((t) => <Tag key={t} label={t} color={C.ink} bg={C.cream2} />)}
            </View>
          )}
          {!!r.items && <T v="caption" style={{ marginTop: 6 }}>🍽 {r.items}</T>}
          {!!r.reply && (
            <View style={styles.reply}>
              <T v="small" color={C.ink}><T v="small" color={C.tomato} style={{ ...font(800) }}>商家回复：</T>{r.reply}</T>
            </View>
          )}
        </Animated.View>
      ))}
    </View>
  );
}

export default function ShopScreen() {
  const { id: idParam } = useLocalSearchParams<{ id: string }>();
  const id = Number(idParam);
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const toast = useToast();
  const shopQ = useShop(id);
  const menu = useMenu(id);
  const cart = useCart();
  const add = useAddToCart();
  const update = useUpdateCartLine();
  const [tab, setTab] = useState<'menu' | 'reviews'>('menu');
  const reviews = useShopReviews(id, tab === 'reviews');
  const [sheetDish, setSheetDish] = useState<Dish | null>(null);
  const [activeCat, setActiveCat] = useState<number | null>(null);
  const [pinned, setPinned] = useState(false);
  const [pending, setPending] = useState<Record<number, number>>({});
  const scrollRef = useRef<ScrollViewInstance>(null);
  const barY = useRef(0);
  const menuY = useRef(0);
  const catY = useRef<Record<number, number>>({});
  const topH = insets.top + 56;

  const shop = shopQ.data?.shop;
  const favorite = shopQ.data?.favorite ?? false;
  const group = cart.data?.groups.find((g) => g.merchant_id === id);
  const qtyByDish = useMemo(() => {
    const m = new Map<number, number>();
    group?.lines.forEach((l) => m.set(l.dish_id, (m.get(l.dish_id) ?? 0) + l.qty));
    return m;
  }, [group]);
  const cats = (menu.data ?? []).filter((c) => c.dishes.length > 0);
  const extra = useMemo(() => {
    let count = 0;
    let cents = 0;
    for (const c of menu.data ?? []) for (const d of c.dishes) {
      const n = pending[d.id] ?? 0;
      count += n;
      cents += n * d.price_cents;
    }
    return { count, cents };
  }, [pending, menu.data]);
  const current = activeCat ?? cats[0]?.id ?? null;

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    const stuck = y >= barY.current - topH;
    if (stuck !== pinned) setPinned(stuck);
    if (tab !== 'menu') return;
    let best: number | null = null;
    for (const c of cats) {
      const top = menuY.current + (catY.current[c.id] ?? 0) - topH - 110;
      if (y >= top) best = c.id;
    }
    if (best != null && best !== activeCat) setActiveCat(best);
  };

  const jump = (catId: number) => {
    setActiveCat(catId);
    const y = menuY.current + (catY.current[catId] ?? 0) - topH - 100;
    scrollRef.current?.scrollTo({ y: Math.max(0, y), animated: true });
  };

  const toggleFav = async () => {
    try {
      const res = favorite ? await api.del<{ favorite: boolean }>(`/me/favorites/${id}`) : await api.put<{ favorite: boolean }>(`/me/favorites/${id}`);
      qc.setQueryData(['shop', id], (o: { shop: Shop; favorite: boolean } | undefined) => (o ? { ...o, favorite: res.favorite } : o));
      qc.invalidateQueries({ queryKey: ['favorites'] });
      toast({ title: res.favorite ? '已收藏，常来哦' : '已取消收藏', emoji: res.favorite ? '💖' : '💔', tone: 'info', duration: 1400 });
    } catch (e) {
      toast({ title: '操作失败', message: errorMessage(e), tone: 'error' });
    }
  };

  // Optimistic +/-: show the new quantity immediately, reconcile when the API answers.
  const bump = (d: Dish, delta: number) => setPending((p) => ({ ...p, [d.id]: (p[d.id] ?? 0) + delta }));
  const quickAdd = async (d: Dish) => {
    bump(d, 1);
    try {
      await add.mutateAsync({ dish_id: d.id, qty: 1 });
    } catch (e) {
      toast({ title: '加购失败', message: errorMessage(e), tone: 'error' });
    } finally {
      bump(d, -1);
    }
  };
  const quickMinus = async (d: Dish) => {
    const line = group?.lines.find((l) => l.dish_id === d.id);
    if (!line) return;
    bump(d, -1);
    try {
      await update.mutateAsync({ id: line.id, qty: line.qty - 1 });
    } catch (e) {
      toast({ title: '操作失败', message: errorMessage(e), tone: 'error' });
    } finally {
      bump(d, 1);
    }
  };

  if (shopQ.isLoading) return <View style={{ flex: 1, backgroundColor: C.cream, paddingTop: 120 }}><Loading /></View>;
  if (!shop) return <View style={{ flex: 1, backgroundColor: C.cream, paddingTop: 120 }}><Empty emoji="🏚️" title="没找到这家店" /></View>;

  const tabBar = (demo: boolean) => (
    <View style={styles.tabBar}>
      <View style={{ flexDirection: 'row', gap: 22, paddingHorizontal: 18, alignItems: 'flex-end' }}>
        {(['menu', 'reviews'] as const).map((t) => (
          <Pressy key={t} dataSet={{ demo: demo ? `shop-tab-${t}` : undefined, active: tab === t ? 'true' : 'false' }} onPress={() => setTab(t)} haptic={false} style={{ paddingVertical: 10 }}>
            <T style={{ ...font(tab === t ? 900 : 700), fontSize: 16, color: tab === t ? C.charcoal : C.muted }}>{t === 'menu' ? '点菜' : `评价 ${shop.rating_count}`}</T>
            {tab === t && <Animated.View entering={FadeIn} style={styles.tabLine} />}
          </Pressy>
        ))}
      </View>
      {tab === 'menu' && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 18, paddingBottom: 10 }}>
          {cats.map((c) => {
            const on = current === c.id;
            return (
              <Pressy key={c.id} dataSet={{ demo: demo ? `menu-cat-${c.id}` : undefined, active: on ? 'true' : 'false' }} onPress={() => jump(c.id)} scaleTo={0.9}
                style={[styles.catChip, on && { backgroundColor: C.charcoal, borderColor: C.charcoal }]}>
                <T style={{ fontSize: 12 }}>{c.icon}</T>
                <T style={{ ...font(800), fontSize: 12.5, color: on ? '#fff' : C.ink }}>{c.name}</T>
              </Pressy>
            );
          })}
        </ScrollView>
      )}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: C.cream }}>
      <ScrollView ref={scrollRef} onScroll={onScroll} scrollEventThrottle={32} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 110 }}>
        <View style={{ height: 210 }}>
          <Img src={shop.banner} seed={shop.id} emoji={shop.logo} style={StyleSheet.absoluteFill} />
          <LinearGradient colors={['rgba(42,37,34,0.45)', 'rgba(42,37,34,0)', 'rgba(255,248,240,0.9)']} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
        </View>
        <InfoCard shop={shop} />
        <View onLayout={(e) => { barY.current = e.nativeEvent.layout.y; }} style={{ marginTop: 14 }}>{tabBar(true)}</View>
        {tab === 'menu' ? (
          <View onLayout={(e) => { menuY.current = e.nativeEvent.layout.y; }}>
            {menu.isLoading && <Loading />}
            {cats.map((c) => (
              <View key={c.id} dataSet={{ demo: `cat-${c.id}` }} onLayout={(e) => { catY.current[c.id] = e.nativeEvent.layout.y; }}>
                <View style={styles.catHead}>
                  <T style={{ fontSize: 15 }}>{c.icon}</T>
                  <T v="h3">{c.name}</T>
                  <T v="caption">{c.dishes.length} 款</T>
                </View>
                {c.dishes.map((d) => (
                  <DishRow key={d.id} dish={d} qty={Math.max(0, (qtyByDish.get(d.id) ?? 0) + (pending[d.id] ?? 0))} onOpen={() => setSheetDish(d)} onAdd={() => quickAdd(d)} onMinus={() => quickMinus(d)} />
                ))}
              </View>
            ))}
          </View>
        ) : reviews.data ? <Reviews summary={reviews.data.summary} reviews={reviews.data.reviews} /> : <Loading />}
      </ScrollView>

      <View pointerEvents="box-none" style={[styles.top, { paddingTop: insets.top + 8, height: topH }, pinned && { backgroundColor: C.cream }]}>
        <RoundIcon icon="chevron-back" demo="back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        {pinned ? <Animated.View entering={FadeIn.duration(160)} style={{ flex: 1 }}><T v="h3" numberOfLines={1} style={{ textAlign: 'center' }}>{shop.name}</T></Animated.View> : <View style={{ flex: 1 }} />}
        <Heart on={favorite} onPress={toggleFav} />
      </View>
      {pinned && <View style={[styles.pinned, { top: topH }, shadow(1)]}>{tabBar(false)}</View>}

      {tab === 'menu' && <CartBar shop={shop} group={group} extra={extra} />}
      <DishSheet dish={sheetDish} open={!!sheetDish} onClose={() => setSheetDish(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, zIndex: 300 },
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  info: { marginTop: -64, marginHorizontal: 14, backgroundColor: C.card, borderRadius: R.xxl, padding: 16 },
  logo: { width: 56, height: 56, borderRadius: 18, backgroundColor: C.cream2, alignItems: 'center', justifyContent: 'center' },
  metaRow: { flexDirection: 'row', marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: C.line },
  notice: { flexDirection: 'row', gap: 6, alignItems: 'center', backgroundColor: C.saffronSoft, borderRadius: R.sm, paddingHorizontal: 10, paddingVertical: 7, marginTop: 10 },
  tabBar: { backgroundColor: C.cream },
  tabLine: { position: 'absolute', bottom: 2, left: '20%', right: '20%', height: 4, borderRadius: 2, backgroundColor: C.tomato },
  catChip: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 32, paddingHorizontal: 12, borderRadius: R.pill, backgroundColor: C.card, borderWidth: 1.5, borderColor: C.line },
  pinned: { position: 'absolute', left: 0, right: 0, zIndex: 299 },
  catHead: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 4 },
  sumCard: { flexDirection: 'row', gap: 14, alignItems: 'center', backgroundColor: C.card, borderRadius: R.xl, padding: 16 },
  distTrack: { flex: 1, height: 6, borderRadius: 3, backgroundColor: C.cream2, overflow: 'hidden' },
  distFill: { height: 6, borderRadius: 3, backgroundColor: C.saffron },
  review: { backgroundColor: C.card, borderRadius: R.xl, padding: 14, marginTop: 12 },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.cream2, alignItems: 'center', justifyContent: 'center' },
  reply: { backgroundColor: C.cream, borderRadius: R.sm, padding: 10, marginTop: 8 },
});
