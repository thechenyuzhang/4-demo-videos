import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Img } from '@/components/Img';
import { Pressy } from '@/components/Pressy';
import { ShopCard } from '@/components/ShopCard';
import { T } from '@/components/T';
import { Chip, Empty, Loading, Section } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { greeting } from '@/lib/format';
import { useHome } from '@/lib/queries';
import { useConnection } from '@/lib/realtime';
import { C, R, font, shadow } from '@/lib/theme';
import type { Banner } from '@/lib/types';

type Sort = 'smart' | 'fast' | 'rating';

function Banners({ banners }: { banners: Banner[] }) {
  const { width } = useWindowDimensions();
  const w = Math.min(width, 430) - 36;
  const ref = useRef<ScrollViewInstance>(null);
  const [page, setPage] = useState(0);
  useEffect(() => {
    if (banners.length < 2) return;
    const t = setInterval(() => {
      setPage((p) => {
        const next = (p + 1) % banners.length;
        ref.current?.scrollTo({ x: next * (w + 10), animated: true });
        return next;
      });
    }, 4200);
    return () => clearInterval(t);
  }, [banners.length, w]);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => setPage(Math.round(e.nativeEvent.contentOffset.x / (w + 10)));
  const open = (b: Banner) => {
    if (b.action === 'ai') router.push('/assistant');
    else if (b.action === 'shop' && b.merchant_id) router.push(`/shop/${b.merchant_id}`);
    else router.push('/me');
  };
  return (
    <View>
      <ScrollView ref={ref} horizontal pagingEnabled={false} snapToInterval={w + 10} decelerationRate="fast" showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScroll} contentContainerStyle={{ paddingHorizontal: 18, gap: 10 }}>
        {banners.map((b, i) => (
          <Pressy key={b.id} dataSet={{ demo: `banner-${b.id}` }} scaleTo={0.97} onPress={() => open(b)} style={[{ width: w, height: 136, borderRadius: R.xl, overflow: 'hidden' }, shadow(1)]}>
            <Img src={b.image} seed={i + 1} emoji="🎉" style={StyleSheet.absoluteFill} />
            <LinearGradient colors={['rgba(42,37,34,0.62)', 'rgba(42,37,34,0.05)']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
            <View style={{ padding: 16, flex: 1, justifyContent: 'flex-end' }}>
              <T style={{ ...font(900), fontSize: 19, color: '#fff', lineHeight: 24 }}>{b.title}</T>
              <T style={{ ...font(700), fontSize: 12.5, color: 'rgba(255,255,255,0.9)', marginTop: 2 }} numberOfLines={1}>{b.subtitle}</T>
            </View>
          </Pressy>
        ))}
      </ScrollView>
      <View style={styles.dots}>
        {banners.map((b, i) => <View key={b.id} style={[styles.dot, i === page && styles.dotOn]} />)}
      </View>
    </View>
  );
}

function AICard() {
  const wobble = useSharedValue(0);
  useEffect(() => {
    wobble.set(withRepeat(withSequence(withTiming(1, { duration: 900 }), withTiming(-1, { duration: 900 })), -1, true));
  }, [wobble]);
  const robot = useAnimatedStyle(() => ({ transform: [{ rotate: `${wobble.value * 8}deg` }, { translateY: wobble.value * -2 }] }));
  const prompts = ['20 块以内吃点辣的', '赶时间，10 分钟能取的', '减脂期来点高蛋白'];
  return (
    <Pressy dataSet={{ demo: 'ai-entry' }} scaleTo={0.97} onPress={() => router.push('/assistant')} style={[styles.ai, shadow(2)]}>
      <LinearGradient colors={['#2A2522', '#4A3428']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Animated.View style={[styles.aiIcon, robot]}>
          <T style={{ fontSize: 26 }}>🤖</T>
        </Animated.View>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <T style={{ ...font(900), fontSize: 17, color: '#fff' }}>AI 帮我点</T>
            <View style={styles.aiPill}><T style={{ ...font(800), fontSize: 10, color: C.charcoal }}>本地大模型</T></View>
          </View>
          <T style={{ ...font(600), fontSize: 12.5, color: 'rgba(255,255,255,0.75)', marginTop: 2 }}>说出预算、口味和时间，帮你挑好并加购</T>
        </View>
        <Ionicons name="arrow-forward-circle" size={28} color={C.saffron} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginTop: 12 }}>
        {prompts.map((p) => (
          <Pressy key={p} dataSet={{ demo: 'ai-prompt' }} scaleTo={0.92} onPress={() => router.push({ pathname: '/assistant', params: { q: p } })} style={styles.aiChip}>
            <T style={{ ...font(700), fontSize: 12, color: '#fff' }}>“{p}”</T>
          </Pressy>
        ))}
      </ScrollView>
    </Pressy>
  );
}

function LiveDot() {
  const { connected } = useConnection();
  const o = useSharedValue(1);
  useEffect(() => {
    o.set(withRepeat(withSequence(withTiming(0.3, { duration: 800 }), withTiming(1, { duration: 800 })), -1));
  }, [o]);
  const anim = useAnimatedStyle(() => ({ opacity: o.value }));
  return (
    <View dataSet={{ demo: 'live', connected: connected ? 'true' : 'false' }} style={styles.live}>
      <Animated.View style={[{ width: 7, height: 7, borderRadius: 4, backgroundColor: connected ? C.basil : C.faint }, connected && anim]} />
      <T v="caption" color={connected ? C.basil : C.muted}>{connected ? '实时' : '连接中'}</T>
    </View>
  );
}

export default function Home() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const home = useHome();
  const [cat, setCat] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>('smart');

  const shops = useMemo(() => {
    let list = [...(home.data?.shops ?? [])];
    if (cat) list = list.filter((s) => s.category === cat);
    if (sort === 'fast') list.sort((a, b) => Number(b.is_open) - Number(a.is_open) || a.wait_minutes - b.wait_minutes);
    if (sort === 'rating') list.sort((a, b) => b.rating - a.rating);
    if (sort === 'smart') list.sort((a, b) => Number(b.is_open) - Number(a.is_open));
    return list;
  }, [home.data, cat, sort]);

  return (
    <View style={{ flex: 1, backgroundColor: C.cream }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 10, paddingBottom: 28 }} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={home.isRefetching} onRefresh={() => { home.refetch(); }} tintColor={C.tomato} />}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Ionicons name="location" size={14} color={C.tomato} />
              <T v="small" color={C.ink} style={{ ...font(800) }}>本部校区 · 7 号宿舍楼</T>
              <Ionicons name="chevron-down" size={12} color={C.ink} />
            </View>
            <T v="h1" style={{ marginTop: 4 }} dataSet={{ demo: 'greeting' }}>{greeting()}，{user?.name ?? '同学'} 👋</T>
          </View>
          <LiveDot />
        </View>

        <Pressy dataSet={{ demo: 'search-entry' }} scaleTo={0.98} onPress={() => router.push('/search')} style={[styles.search, shadow(1)]}>
          <Ionicons name="search" size={18} color={C.muted} />
          <T v="body" color={C.faint} style={{ flex: 1 }}>搜一搜：牛肉面 / 奶茶 / 轻食</T>
          <View style={styles.searchBtn}><T style={{ ...font(800), fontSize: 12, color: '#fff' }}>搜索</T></View>
        </Pressy>

        {home.isLoading ? <Loading /> : home.error ? (
          <Empty emoji="📡" title="连不上食堂服务器" hint="确认 API 已启动后下拉刷新" />
        ) : (
          <Animated.View entering={FadeIn.duration(300)}>
            <Banners banners={home.data?.banners ?? []} />

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 14, gap: 4, marginTop: 14 }}>
              {(home.data?.categories ?? []).map((c) => {
                const on = cat === c.key;
                return (
                  <Pressy key={c.key} dataSet={{ demo: `category-${c.key}`, active: on ? 'true' : 'false' }} scaleTo={0.9} onPress={() => setCat(on ? null : c.key)} style={styles.cat}>
                    <View style={[styles.catIcon, { backgroundColor: c.color }, on && { borderColor: C.tomato, borderWidth: 2.5 }]}>
                      <T style={{ fontSize: 26 }}>{c.emoji}</T>
                    </View>
                    <T style={{ ...font(on ? 900 : 700), fontSize: 12, color: on ? C.tomato : C.ink, marginTop: 6 }}>{c.name}</T>
                  </Pressy>
                );
              })}
            </ScrollView>

            <View style={{ paddingHorizontal: 18, marginTop: 16 }}>
              <AICard />
            </View>

            <Section title={cat ? `${home.data?.categories.find((c) => c.key === cat)?.name ?? ''}` : '附近窗口'} right={
              <T v="caption">实时排队 · 动态预估</T>
            }>
              <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 18, marginBottom: 12 }}>
                <Chip label="综合推荐" demo="sort-smart" active={sort === 'smart'} onPress={() => setSort('smart')} />
                <Chip label="出餐最快" emoji="⚡" demo="sort-fast" active={sort === 'fast'} onPress={() => setSort('fast')} />
                <Chip label="评分最高" emoji="⭐" demo="sort-rating" active={sort === 'rating'} onPress={() => setSort('rating')} />
              </View>
              {shops.map((s, i) => <ShopCard key={s.id} shop={s} index={i} />)}
              {shops.length === 0 && <Empty emoji="🍽️" title="这个分类暂时没有窗口" />}
            </Section>
          </Animated.View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, marginBottom: 14 },
  live: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: C.card, paddingHorizontal: 10, paddingVertical: 6, borderRadius: R.pill },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 18, height: 46, borderRadius: R.pill, backgroundColor: C.card, paddingLeft: 16, paddingRight: 5, marginBottom: 16 },
  searchBtn: { backgroundColor: C.tomato, borderRadius: R.pill, paddingHorizontal: 14, height: 36, justifyContent: 'center' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 5, marginTop: 8 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#EAD9C9' },
  dotOn: { width: 18, backgroundColor: C.tomato },
  cat: { alignItems: 'center', width: 70 },
  catIcon: { width: 54, height: 54, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  ai: { borderRadius: R.xl, padding: 16, overflow: 'hidden' },
  aiIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  aiPill: { backgroundColor: C.saffron, borderRadius: R.pill, paddingHorizontal: 7, paddingVertical: 1 },
  aiChip: { backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: R.pill, paddingHorizontal: 12, paddingVertical: 7, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
});
