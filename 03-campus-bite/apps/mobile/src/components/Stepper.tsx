import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { C, font } from '@/lib/theme';
import { Pressy } from './Pressy';
import { T } from './T';

/** − qty + stepper; the + button is a solid tomato bubble. */
export function Stepper({ qty, onChange, demo, disabled }: { qty: number; onChange: (n: number) => void; demo?: string; disabled?: boolean }) {
  return (
    <View dataSet={{ demo, qty }} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      {qty > 0 && (
        <Animated.View entering={ZoomIn.springify()} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Pressy dataSet={{ demo: demo ? `${demo}-minus` : undefined }} onPress={() => onChange(qty - 1)} scaleTo={0.85}
            style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: C.tomato, alignItems: 'center', justifyContent: 'center', backgroundColor: C.card }}>
            <Ionicons name="remove" size={16} color={C.tomato} />
          </Pressy>
          <T style={{ ...font(800, true), fontSize: 15, minWidth: 14, textAlign: 'center', color: C.charcoal }}>{qty}</T>
        </Animated.View>
      )}
      <Pressy dataSet={{ demo: demo ? `${demo}-plus` : undefined }} disabled={disabled} onPress={() => onChange(qty + 1)} scaleTo={0.85}
        style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: disabled ? C.faint : C.tomato, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="add" size={18} color="#fff" />
      </Pressy>
    </View>
  );
}
