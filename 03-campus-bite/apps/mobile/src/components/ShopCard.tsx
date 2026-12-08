import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { distance, sales } from '@/lib/format';
import { C, R, shadow } from '@/lib/theme';
import type { Shop } from '@/lib/types';
import { Img } from './Img';
import { Pressy } from './Pressy';
import { T } from './T';
import { Tag, WaitBadge } from './ui';

export function ShopCard({ shop, index = 0 }: { shop: Shop; index?: number }) {
  return (
    <Animated.View entering={FadeInDown.delay(60 * index).springify().damping(16)}>
      <Pressy dataSet={{ demo: `shop-${shop.id}`, open: shop.is_open ? 'true' : 'false' }} scaleTo={0.97}
        onPress={() => router.push(`/shop/${shop.id}`)} style={[styles.card, shadow(1)]}>
        <View>
          <Img src={shop.banner} emoji={shop.logo} seed={shop.id} style={styles.img} />
          <View style={styles.logo}><T style={{ fontSize: 16 }}>{shop.logo}</T></View>
          {!shop.is_open && (
            <View style={styles.closed}><T v="caption" color="#fff">休息中</T></View>
          )}
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <T v="title" numberOfLines={1}>{shop.name}</T>
          <View style={styles.row}>
            <Ionicons name="star" size={12} color={C.saffron} />
            <T v="caption" color={C.charcoal}>{shop.rating.toFixed(1)}</T>
            <T v="caption">· 月售 {sales(shop.monthly_sales)} · {distance(shop.distance_m)}</T>
          </View>
          <WaitBadge demo={`wait-${shop.id}`} level={shop.is_open ? shop.wait_level : 'closed'} minutes={shop.wait_minutes} queue={shop.queue_length} />
          <View style={[styles.row, { gap: 4 }]}>
            {shop.tags.slice(0, 3).map((t) => <Tag key={t} label={t} color={C.ink} bg={C.cream2} />)}
          </View>
        </View>
      </Pressy>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', gap: 12, backgroundColor: C.card, borderRadius: R.xl, padding: 12, marginHorizontal: 18, marginBottom: 12 },
  img: { width: 92, height: 92, borderRadius: R.lg },
  logo: { position: 'absolute', left: -4, bottom: -4, width: 30, height: 30, borderRadius: 15, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: C.cream },
  closed: { ...StyleSheet.absoluteFill, borderRadius: R.lg, backgroundColor: 'rgba(42,37,34,0.55)', alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 3, flexWrap: 'wrap' },
});
