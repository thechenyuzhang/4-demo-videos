import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { C, R } from '@/lib/theme';

/**
 * Bottom sheet rendered inline (absolute) rather than via <Modal>, so it stays
 * inside the phone frame on web and behaves the same on iOS/Android.
 */
export function Sheet({ open, onClose, children, footer, demo, maxHeight = '86%' }: {
  open: boolean; onClose: () => void; children: ReactNode; footer?: ReactNode; demo?: string; maxHeight?: `${number}%` | number;
}) {
  const insets = useSafeAreaInsets();
  if (!open) return null;
  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 500 }]}>
      <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(160)} style={[StyleSheet.absoluteFill, { backgroundColor: C.overlay }]}>
        <Pressable dataSet={{ demo: demo ? `${demo}-backdrop` : 'sheet-backdrop' }} style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>
      <Animated.View dataSet={{ demo }} entering={SlideInDown.springify().damping(18).stiffness(180)} exiting={SlideOutDown.duration(200)}
        style={[styles.sheet, { maxHeight, paddingBottom: footer ? 0 : insets.bottom + 16 }]}>
        <View style={styles.grabber} />
        <ScrollView bounces={false} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 16 }} showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
        {footer ? <View style={[styles.footer, { paddingBottom: insets.bottom + 14 }]}>{footer}</View> : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: C.cream, borderTopLeftRadius: R.xxl, borderTopRightRadius: R.xxl, overflow: 'hidden' },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: '#E6D8CB', marginTop: 10, marginBottom: 8 },
  footer: { paddingHorizontal: 20, paddingTop: 12, borderTopWidth: 1, borderTopColor: C.line, backgroundColor: C.card },
});
