import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import Animated, { Easing, FadeIn, ZoomIn, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { yuan } from '@/lib/format';
import { C, R, font, shadow } from '@/lib/theme';
import { T } from './T';

/** Card-swipe / QR-scan payment animation shown while the order is being placed. */
export function PayOverlay({ method, phase, amount, name }: { method: 'campus_card' | 'qr'; phase: 'paying' | 'done'; amount: number; name: string }) {
  const slide = useSharedValue(-220);
  const scan = useSharedValue(0);
  useEffect(() => {
    slide.set(withSequence(withTiming(0, { duration: 650, easing: Easing.out(Easing.back(1.4)) }), withDelay(150, withTiming(18, { duration: 380 }))));
    scan.set(withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) }), -1, true));
  }, [slide, scan]);
  const cardStyle = useAnimatedStyle(() => ({ transform: [{ translateX: slide.value }, { rotate: `${slide.value / 40}deg` }] }));
  const scanStyle = useAnimatedStyle(() => ({ transform: [{ translateY: scan.value * 150 }] }));
  const done = phase === 'done';

  return (
    <Animated.View entering={FadeIn.duration(160)} dataSet={{ demo: 'pay-overlay', state: phase }} style={[StyleSheet.absoluteFill, styles.backdrop]}>
      <View style={[styles.box, shadow(3)]}>
        <T v="h3">{method === 'campus_card' ? '校园卡支付' : '扫码支付'}</T>
        <T style={{ ...font(800, true), fontSize: 30, color: C.charcoal, marginTop: 2 }}>¥{yuan(amount)}</T>
        <View style={styles.stage}>
          {method === 'campus_card' ? (
            <>
              <View style={styles.reader}>
                <View style={[styles.readerLight, { backgroundColor: done ? C.basil : C.saffron }]} />
                <T style={{ ...font(800), fontSize: 10, color: 'rgba(255,255,255,0.7)' }}>CAMPUS POS</T>
              </View>
              <Animated.View style={[styles.card, cardStyle]}>
                <LinearGradient colors={[C.tomato, '#FF8A3D']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
                <T style={{ ...font(900), fontSize: 13, color: '#fff' }}>🎓 校园一卡通</T>
                <View style={styles.chip} />
                <T style={{ ...font(800), fontSize: 11, color: 'rgba(255,255,255,0.9)' }}>{name} · 2023010001</T>
              </Animated.View>
            </>
          ) : (
            <View style={styles.qr}>
              <QRCode value={`campusbite://pay/${name}/${amount}`} size={150} color={C.charcoal} backgroundColor="#fff" />
              {!done && <Animated.View style={[styles.scanLine, scanStyle]} />}
            </View>
          )}
          {done && (
            <Animated.View entering={ZoomIn.springify().damping(9)} style={styles.check}>
              <Ionicons name="checkmark" size={44} color="#fff" />
            </Animated.View>
          )}
        </View>
        <T v="title" color={done ? C.basil : C.ink} dataSet={{ demo: 'pay-status' }}>{done ? '支付成功，订单已发送到窗口' : method === 'campus_card' ? '正在刷卡…' : '请使用微信 / 支付宝扫码…'}</T>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: C.overlay, alignItems: 'center', justifyContent: 'center', zIndex: 900 },
  box: { width: 300, backgroundColor: C.cream, borderRadius: R.xxl, padding: 22, alignItems: 'center' },
  stage: { width: 240, height: 190, alignItems: 'center', justifyContent: 'center', marginVertical: 14 },
  reader: { position: 'absolute', bottom: 6, width: 150, height: 58, borderRadius: 16, backgroundColor: C.charcoal, alignItems: 'center', justifyContent: 'center', gap: 6 },
  readerLight: { width: 30, height: 6, borderRadius: 3 },
  card: { position: 'absolute', top: 14, width: 190, height: 116, borderRadius: 16, padding: 14, justifyContent: 'space-between', overflow: 'hidden' },
  chip: { width: 34, height: 24, borderRadius: 6, backgroundColor: C.saffron },
  qr: { padding: 12, backgroundColor: '#fff', borderRadius: R.lg, overflow: 'hidden' },
  scanLine: { position: 'absolute', left: 8, right: 8, top: 12, height: 3, borderRadius: 2, backgroundColor: C.tomato, opacity: 0.85 },
  check: { position: 'absolute', width: 76, height: 76, borderRadius: 38, backgroundColor: C.basil, alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: '#fff' },
});
