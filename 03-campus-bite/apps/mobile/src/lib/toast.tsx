import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { SlideInUp, SlideOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { C, R, font, shadow } from './theme';

export type ToastTone = 'success' | 'info' | 'warn' | 'error';
export interface ToastInput { title: string; message?: string; emoji?: string; tone?: ToastTone; onPress?: () => void; duration?: number }
interface ToastItem extends ToastInput { id: number }

const ToastContext = createContext<(t: ToastInput) => void>(() => undefined);

const toneColor: Record<ToastTone, string> = { success: C.basil, info: C.tomato, warn: C.saffron, error: '#D92D20' };
const toneEmoji: Record<ToastTone, string> = { success: '✅', info: '🔔', warn: '⚠️', error: '😵' };

export function ToastProvider({ children }: { children: ReactNode }) {
  const [item, setItem] = useState<ToastItem | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seq = useRef(0);
  const insets = useSafeAreaInsets();

  const show = useCallback((t: ToastInput) => {
    seq.current += 1;
    setItem({ ...t, id: seq.current });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setItem(null), t.duration ?? 2800);
  }, []);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const value = useMemo(() => show, [show]);
  const tone = item?.tone ?? 'info';
  return (
    <ToastContext.Provider value={value}>
      {children}
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: 1000 }]}>
        {item && (
          <Animated.View key={item.id} entering={SlideInUp.springify().damping(16)} exiting={SlideOutUp.duration(220)}
            style={[styles.wrap, { top: insets.top + 8 }]}>
            <Pressable dataSet={{ demo: 'toast' }} onPress={() => { item.onPress?.(); setItem(null); }} style={[styles.toast, shadow(3)]}>
              <View style={[styles.dot, { backgroundColor: toneColor[tone] + '22' }]}>
                <Text style={styles.emoji}>{item.emoji ?? toneEmoji[tone]}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title} numberOfLines={1}>{item.title}</Text>
                {!!item.message && <Text style={styles.msg} numberOfLines={2}>{item.message}</Text>}
              </View>
              <View style={[styles.bar, { backgroundColor: toneColor[tone] }]} />
            </Pressable>
          </Animated.View>
        )}
      </View>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 12, right: 12 },
  toast: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: R.xl, paddingVertical: 12, paddingHorizontal: 14, overflow: 'hidden' },
  dot: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 20 },
  title: { ...font(800), fontSize: 15, color: C.charcoal },
  msg: { ...font(600), fontSize: 12.5, color: C.muted, marginTop: 2 },
  bar: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 5 },
});
