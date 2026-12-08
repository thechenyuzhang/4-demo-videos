import { Image, type ImageStyle } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { StyleSheet, Text, View, type StyleProp } from 'react-native';

import { assetUrl } from '@/lib/config';

const palettes: [string, string][] = [
  ['#FFD3C2', '#FF8A65'],
  ['#FFE7B3', '#FFB020'],
  ['#CFEFD4', '#63B96F'],
  ['#FFD9E3', '#FF7A93'],
  ['#E6DDFE', '#9C83F5'],
];

/** Remote food photo with a warm gradient + emoji fallback while loading / on 404. */
export function Img({ src, style, emoji = '🍽️', seed = 0, radius }: { src?: string | null; style?: StyleProp<ImageStyle>; emoji?: string; seed?: number; radius?: number }) {
  const [failed, setFailed] = useState(false);
  const uri = assetUrl(src);
  const pal = palettes[Math.abs(seed) % palettes.length];
  return (
    <View style={[styles.box, style as object, radius != null && { borderRadius: radius }]}>
      <LinearGradient colors={pal} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, styles.center]}>
        <Text style={styles.emoji}>{emoji}</Text>
      </View>
      {!!uri && !failed && (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} onError={() => setFailed(true)} cachePolicy="memory-disk" />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 30, opacity: 0.9 },
});
