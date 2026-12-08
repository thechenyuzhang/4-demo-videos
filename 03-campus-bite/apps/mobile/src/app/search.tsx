import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { DishSheet } from '@/components/DishSheet';
import { Img } from '@/components/Img';
import { Pressy } from '@/components/Pressy';
import { ShopCard } from '@/components/ShopCard';
import { T } from '@/components/T';
import { Chip, Empty, Loading, Page, Price, RoundIcon } from '@/components/ui';
import { useSearch } from '@/lib/queries';
import { C, R, font, shadow } from '@/lib/theme';
import type { Dish } from '@/lib/types';

const hot = ['牛肉面', '麻辣香锅', '奶茶', '沙拉', '烤串', '清真', '咖啡', '饺子'];

export default function SearchScreen() {
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [dish, setDish] = useState<Dish | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 280);
    return () => clearTimeout(t);
  }, [text]);
  const res = useSearch(q);

  return (
    <Page>
      <View style={styles.bar}>
        <RoundIcon icon="chevron-back" demo="back" onPress={() => router.back()} />
        <View style={[styles.input, shadow(1)]}>
          <Ionicons name="search" size={17} color={C.muted} />
          <TextInput dataSet={{ demo: 'search-input' }} autoFocus value={text} onChangeText={setText} placeholder="搜菜品、窗口、口味" placeholderTextColor={C.faint}
            returnKeyType="search" onSubmitEditing={() => setQ(text.trim())} style={styles.field} />
          {!!text && <Pressy onPress={() => setText('')}><Ionicons name="close-circle" size={18} color={C.faint} /></Pressy>}
        </View>
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {!q ? (
          <View style={{ padding: 18 }}>
            <T v="h3" style={{ marginBottom: 12 }}>🔥 大家都在搜</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {hot.map((h) => <Chip key={h} label={h} demo={`hot-${h}`} onPress={() => setText(h)} />)}
            </View>
          </View>
        ) : res.isLoading ? <Loading label="正在翻菜单…" /> : (
          <View>
            {(res.data?.shops.length ?? 0) > 0 && (
              <View style={{ marginTop: 6 }}>
                <T v="h3" style={{ paddingHorizontal: 18, marginBottom: 10 }}>窗口</T>
                {res.data?.shops.map((s, i) => <ShopCard key={s.id} shop={s} index={i} />)}
              </View>
            )}
            {(res.data?.dishes.length ?? 0) > 0 && (
              <View style={{ marginTop: 6 }}>
                <T v="h3" style={{ paddingHorizontal: 18, marginBottom: 10 }}>菜品 · {res.data?.dishes.length}</T>
                {res.data?.dishes.map((d, i) => (
                  <Animated.View key={d.id} entering={FadeInDown.delay(i * 35)}>
                    <Pressy dataSet={{ demo: `search-dish-${d.id}` }} onPress={() => router.push(`/shop/${d.merchant_id}`)} scaleTo={0.97} style={[styles.dish, shadow(1)]}>
                      <Img src={d.image} seed={d.id} style={{ width: 70, height: 70, borderRadius: R.md }} />
                      <View style={{ flex: 1, gap: 2 }}>
                        <T v="title" numberOfLines={1}>{d.name}</T>
                        <T v="caption" numberOfLines={1}>{d.merchant_name}</T>
                        <Price cents={d.price_cents} original={d.original_price_cents} size={16} />
                      </View>
                      {d.is_sold_out ? <T v="caption">已售罄</T> : (
                        <Pressy dataSet={{ demo: `search-add-${d.id}` }} onPress={() => setDish(d)} scaleTo={0.85} style={styles.add}>
                          <Ionicons name="add" size={20} color="#fff" />
                        </Pressy>
                      )}
                    </Pressy>
                  </Animated.View>
                ))}
              </View>
            )}
            {res.data && res.data.shops.length === 0 && res.data.dishes.length === 0 && (
              <Empty emoji="🤔" title={`没找到「${q}」`} hint="换个关键词，或者问问 AI 助手" />
            )}
          </View>
        )}
      </ScrollView>
      <DishSheet dish={dish} open={!!dish} onClose={() => setDish(null)} />
    </Page>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 8 },
  input: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, borderRadius: R.pill, backgroundColor: C.card, paddingHorizontal: 14 },
  field: { flex: 1, height: 44, ...font(700), fontSize: 15, color: C.charcoal, outlineStyle: 'none' } as object,
  dish: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: R.lg, padding: 10, marginHorizontal: 18, marginBottom: 10 },
  add: { width: 32, height: 32, borderRadius: 16, backgroundColor: C.tomato, alignItems: 'center', justifyContent: 'center' },
});
