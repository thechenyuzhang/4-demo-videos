import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { T } from '@/components/T';
import { Button } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { C, R, font, shadow } from '@/lib/theme';

const floaters = ['🍜', '🧋', '🍢', '🥗', '🍛', '🥟'];

function Floater({ emoji, i }: { emoji: string; i: number }) {
  const y = useSharedValue(0);
  useEffect(() => {
    y.set(withDelay(i * 180, withRepeat(withSequence(withTiming(-10, { duration: 1100 + i * 90 }), withTiming(0, { duration: 1100 + i * 90 })), -1)));
  }, [y, i]);
  const anim = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }, { rotate: `${(i % 2 ? 1 : -1) * 10}deg` }] }));
  const pos = [
    { top: 30, left: 24 }, { top: 18, right: 40 }, { top: 120, left: 60 }, { top: 104, right: 18 }, { top: 196, left: 18 }, { top: 186, right: 74 },
  ][i];
  return <Animated.Text style={[{ position: 'absolute', fontSize: 34 }, pos, anim]}>{emoji}</Animated.Text>;
}

export default function Login() {
  const { login } = useAuth();
  const insets = useSafeAreaInsets();
  const [username, setUsername] = useState('2023010001');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const logo = useSharedValue(0.6);
  useEffect(() => {
    logo.set(withSpring(1, { damping: 7, stiffness: 140 }));
  }, [logo]);
  const logoStyle = useAnimatedStyle(() => ({ transform: [{ scale: logo.value }] }));

  const submit = async () => {
    setError('');
    setBusy(true);
    try {
      await login(username.trim(), password);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: C.cream }}>
      <LinearGradient colors={[C.tomato, '#FF7A45', C.saffron]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, { paddingTop: insets.top + 24 }]}>
        {floaters.map((e, i) => <Floater key={e} emoji={e} i={i} />)}
        <Animated.View style={[styles.logo, shadow(3), logoStyle]}>
          <T style={{ ...font(900), fontSize: 40, color: C.tomato, lineHeight: 48 }}>食</T>
        </Animated.View>
        <T style={{ ...font(800, true), fontSize: 30, color: '#fff', marginTop: 14, lineHeight: 36 }}>食刻 CampusBite</T>
        <T style={{ ...font(700), fontSize: 14, color: 'rgba(255,255,255,0.92)', marginTop: 4 }}>下课不排队，到点就开饭</T>
      </LinearGradient>

      <Animated.View entering={FadeInDown.springify().damping(16)} style={[styles.card, shadow(2)]}>
        <T v="h2">学号登录</T>
        <T v="small" style={{ marginTop: 4 }}>演示账号：2023010001 / campus123</T>
        <View style={styles.field}>
          <Ionicons name="school-outline" size={18} color={C.muted} />
          <TextInput dataSet={{ demo: 'login-username' }} value={username} onChangeText={setUsername} placeholder="学号" placeholderTextColor={C.faint}
            autoCapitalize="none" keyboardType="number-pad" style={styles.input} />
        </View>
        <View style={styles.field}>
          <Ionicons name="lock-closed-outline" size={18} color={C.muted} />
          <TextInput dataSet={{ demo: 'login-password' }} value={password} onChangeText={setPassword} placeholder="密码" placeholderTextColor={C.faint}
            secureTextEntry onSubmitEditing={submit} style={styles.input} />
        </View>
        {!!error && <T v="small" color="#D92D20" style={{ marginTop: 10 }} dataSet={{ demo: 'login-error' }}>{error}</T>}
        <Button title="登录开饭" icon="restaurant" demo="login-submit" loading={busy} disabled={!username || !password} onPress={submit} style={{ marginTop: 18 }} />
        <T v="caption" style={{ textAlign: 'center', marginTop: 14 }}>登录即同意《食刻用户协议》与《隐私政策》</T>
      </Animated.View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  hero: { height: 330, alignItems: 'center', justifyContent: 'center', borderBottomLeftRadius: 36, borderBottomRightRadius: 36, overflow: 'hidden' },
  logo: { width: 84, height: 84, borderRadius: 28, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  card: { marginHorizontal: 18, marginTop: -40, backgroundColor: C.card, borderRadius: R.xxl, padding: 22 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, height: 50, borderRadius: R.md, backgroundColor: C.cream, paddingHorizontal: 14 },
  input: { flex: 1, height: 50, ...font(700), fontSize: 15, color: C.charcoal, outlineStyle: 'none' } as object,
});
