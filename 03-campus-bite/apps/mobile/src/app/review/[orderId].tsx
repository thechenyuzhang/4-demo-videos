import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Img } from '@/components/Img';
import { Pressy } from '@/components/Pressy';
import { T } from '@/components/T';
import { Button, Card, Chip, Loading, Page, TopBar } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { useOrder, useReviewTags } from '@/lib/queries';
import { C, R, font, shadow } from '@/lib/theme';
import { useToast } from '@/lib/toast';

const words = ['', '很差', '一般', '还行', '满意', '超赞'];
const faces = ['', '😖', '😕', '🙂', '😋', '🤩'];

function Star({ n, value, onPress }: { n: number; value: number; onPress: () => void }) {
  const s = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Pressy dataSet={{ demo: `star-${n}` }} haptic onPress={() => { s.set(withSequence(withTiming(1.4, { duration: 100 }), withSpring(1, { damping: 4 }))); onPress(); }}>
      <Animated.Text style={[{ fontSize: 40, color: value >= n ? C.saffron : '#E8DCD0' }, anim]}>★</Animated.Text>
    </Pressy>
  );
}

export default function ReviewScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const id = Number(orderId);
  const insets = useSafeAreaInsets();
  const order = useOrder(id);
  const tagsQ = useReviewTags();
  const qc = useQueryClient();
  const toast = useToast();
  const [rating, setRating] = useState(5);
  const [tags, setTags] = useState<string[]>([]);
  const [content, setContent] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    try {
      await api.post(`/orders/${id}/review`, { rating, tags, content: content.trim() });
      qc.invalidateQueries({ queryKey: ['order', id] });
      qc.invalidateQueries({ queryKey: ['orders'] });
      qc.invalidateQueries({ queryKey: ['reviews'] });
      toast({ title: '感谢你的评价！', message: '商家会尽快回复你～', emoji: '💌', tone: 'success' });
      if (router.canGoBack()) router.back();
      else router.replace(`/order/${id}`);
    } catch (e) {
      toast({ title: '提交失败', message: errorMessage(e), tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const o = order.data;
  return (
    <Page>
      <TopBar title="评价订单" />
      {!o ? <Loading /> : (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120, gap: 12 }} showsVerticalScrollIndicator={false}>
          <Card style={{ alignItems: 'center' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'stretch' }}>
              <Img src={o.merchant_banner} seed={o.merchant_id} emoji={o.merchant_logo} style={{ width: 40, height: 40, borderRadius: 14 }} />
              <View style={{ flex: 1 }}>
                <T v="title">{o.merchant_name}</T>
                <T v="caption" numberOfLines={1}>{o.items.map((i) => i.name).join('、')}</T>
              </View>
            </View>
            <T style={{ fontSize: 44, marginTop: 14 }}>{faces[rating]}</T>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}>
              {[1, 2, 3, 4, 5].map((n) => <Star key={n} n={n} value={rating} onPress={() => setRating(n)} />)}
            </View>
            <T style={{ ...font(900), fontSize: 16, color: C.saffron, marginTop: 2 }} dataSet={{ demo: 'rating-word' }}>{words[rating]}</T>
          </Card>
          <Card>
            <T v="title" style={{ marginBottom: 10 }}>说说哪里好（可多选）</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {(tagsQ.data ?? []).map((t) => {
                const neg = ['偏咸', '偏油', '等太久'].includes(t);
                const on = tags.includes(t);
                return <Chip key={t} label={t} demo={`tag-${t}`} tone={neg ? 'saffron' : 'tomato'} active={on} onPress={() => setTags((x) => (on ? x.filter((y) => y !== t) : [...x, t]))} />;
              })}
            </View>
            <TextInput dataSet={{ demo: 'review-content' }} value={content} onChangeText={setContent} multiline maxLength={200}
              placeholder="味道、分量、出餐速度怎么样？给同学们一点参考吧～" placeholderTextColor={C.faint} style={styles.input} />
            <T v="caption" style={{ textAlign: 'right', marginTop: 4 }}>{content.length}/200</T>
          </Card>
        </ScrollView>
      )}
      <View style={[styles.bottom, shadow(2), { paddingBottom: insets.bottom + 12 }]}>
        <Button title="提交评价" icon="send" demo="review-submit" loading={busy} disabled={!o} onPress={submit} />
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: 96, borderRadius: R.md, backgroundColor: C.cream, padding: 12, marginTop: 14, ...font(600), fontSize: 14, color: C.charcoal, textAlignVertical: 'top', outlineStyle: 'none' } as object,
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: C.card, paddingHorizontal: 18, paddingTop: 12, borderTopLeftRadius: R.xl, borderTopRightRadius: R.xl },
});
