import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View, type ScrollViewInstance } from 'react-native';
import Animated, { FadeInUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CartCard, DishCards, ShopWaits, Thinking, ToolChip, type Part } from '@/components/AIParts';
import { DishSheet } from '@/components/DishSheet';
import { Pressy } from '@/components/Pressy';
import { T } from '@/components/T';
import { RoundIcon } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { streamChat, type AIEvent, type ChatMessage } from '@/lib/aiStream';
import { useAuth } from '@/lib/auth';
import { C, R, font, shadow } from '@/lib/theme';
import { useToast } from '@/lib/toast';
import type { Cart, DishCard, Shop } from '@/lib/types';

interface Msg { id: string; role: 'user' | 'assistant'; parts: Part[]; state: 'streaming' | 'done'; startedAt: number }

const suggestions = ['20 块以内，想吃点辣的', '赶时间，10 分钟内能取的', '减脂期，来份高蛋白', '来杯少糖的奶茶', '现在哪家排队最少？'];
let seq = 0;
const nextId = () => `m${++seq}`;

function textOf(m: Msg) {
  return m.parts.filter((p): p is Extract<Part, { kind: 'text' }> => p.kind === 'text').map((p) => p.text).join('');
}

function apply(parts: Part[], ev: AIEvent): Part[] {
  const out = ev.type === 'tool' ? [...parts] : parts.map((p) => (p.kind === 'tool' && !p.done ? { ...p, done: true } : p));
  switch (ev.type) {
    case 'text': {
      const last = out[out.length - 1];
      if (last?.kind === 'text') out[out.length - 1] = { ...last, text: last.text + String(ev.delta ?? '') };
      else out.push({ kind: 'text', text: String(ev.delta ?? '') });
      return out;
    }
    case 'tool':
      return [...out.map((p) => (p.kind === 'tool' && !p.done ? { ...p, done: true } : p)), { kind: 'tool', name: String(ev.name), label: String(ev.label ?? ev.name), done: false }];
    case 'dishes':
      return [...out, { kind: 'dishes', title: String(ev.title ?? '为你挑了这些'), dishes: (ev.dishes as DishCard[]) ?? [] }];
    case 'shops':
      return [...out, { kind: 'shops', shops: (ev.shops as Shop[]) ?? [] }];
    case 'cart':
      return [...out, { kind: 'cart', dish: ev.dish as DishCard, qty: Number(ev.qty ?? 1), options_text: String(ev.options_text ?? ''), merchant_id: Number(ev.merchant_id), cart_count: Number(ev.cart_count ?? 0), cart_total_cents: Number(ev.cart_total_cents ?? 0), shop_subtotal_cents: Number(ev.shop_subtotal_cents ?? 0) }];
    case 'error':
      return [...out, { kind: 'error', message: String(ev.message ?? 'AI 出错了') }];
    default:
      return out;
  }
}

export default function Assistant() {
  const { q } = useLocalSearchParams<{ q?: string }>();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState<Set<number>>(new Set());
  const [sheetDish, setSheetDish] = useState<number | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const abort = useRef<AbortController | null>(null);
  const autoSent = useRef(false);
  const history = useRef<Msg[]>([]);

  useEffect(() => () => abort.current?.abort(), []);

  const send = useCallback(async (raw: string) => {
    const content = raw.trim();
    if (!content || busy) return;
    setText('');
    setBusy(true);
    const user: Msg = { id: nextId(), role: 'user', parts: [{ kind: 'text', text: content }], state: 'done', startedAt: Date.now() };
    const bot: Msg = { id: nextId(), role: 'assistant', parts: [], state: 'streaming', startedAt: Date.now() };
    const payload: ChatMessage[] = [...history.current, user].slice(-8).map((m) => ({
      role: m.role,
      content: textOf(m) || (m.role === 'assistant' ? '（已展示推荐卡片）' : ''),
      dish_ids: m.parts.flatMap((p) => (p.kind === 'dishes' ? p.dishes.map((d) => d.id) : [])),
    }));
    history.current = [...history.current, user, bot];
    setMsgs([...history.current]);
    const update = (fn: (m: Msg) => Msg) => {
      history.current = history.current.map((m) => (m.id === bot.id ? fn(m) : m));
      setMsgs([...history.current]);
    };
    const ctl = new AbortController();
    abort.current = ctl;
    const timer = setTimeout(() => ctl.abort(), 170_000);
    try {
      await streamChat(payload, (ev) => {
        if (ev.type === 'cart') {
          qc.invalidateQueries({ queryKey: ['cart'] });
          const d = ev.dish as DishCard | undefined;
          if (d) setAdded((s) => new Set(s).add(d.id));
        }
        if (ev.type === 'done') return;
        update((m) => ({ ...m, parts: apply(m.parts, ev) }));
      }, ctl.signal);
    } catch (e) {
      const msg = ctl.signal.aborted ? 'AI 响应超时了，本地模型可能正忙，换个说法再试试？' : errorMessage(e);
      update((m) => ({ ...m, parts: [...m.parts, { kind: 'error', message: msg }] }));
    } finally {
      clearTimeout(timer);
      update((m) => ({ ...m, state: 'done', parts: m.parts.map((p) => (p.kind === 'tool' ? { ...p, done: true } : p)) }));
      setBusy(false);
    }
  }, [busy, qc]);

  useEffect(() => {
    if (q && !autoSent.current) {
      autoSent.current = true;
      const t = setTimeout(() => send(String(q)), 350);
      return () => clearTimeout(t);
    }
  }, [q, send]);

  const addDish = async (d: DishCard) => {
    if (d.has_options) {
      setSheetDish(d.id);
      return;
    }
    try {
      const res = await api.post<{ cart: Cart }>('/cart/items', { dish_id: d.id, qty: 1 });
      qc.setQueryData(['cart'], res.cart);
      setAdded((s) => new Set(s).add(d.id));
      toast({ title: '已加入购物车', message: d.name, emoji: '🛒', tone: 'success', duration: 1500 });
    } catch (e) {
      toast({ title: '加购失败', message: errorMessage(e), tone: 'error' });
    }
  };

  const reset = () => {
    abort.current?.abort();
    history.current = [];
    setMsgs([]);
    setAdded(new Set());
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: C.cream }}>
      <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
        <RoundIcon icon="chevron-down" demo="ai-close" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <T v="h3">AI 点餐助手</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.basil }} />
            <T v="caption">qwen3 · 本地运行 · 不上传数据</T>
          </View>
        </View>
        <RoundIcon icon="refresh" demo="ai-reset" onPress={reset} />
      </View>

      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 24 }} showsVerticalScrollIndicator={false}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })} keyboardShouldPersistTaps="handled">
        <Animated.View entering={FadeInUp.springify()} style={styles.welcome}>
          <LinearGradient colors={[C.tomato, '#FF8A3D']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          <T style={{ fontSize: 30 }}>🤖</T>
          <T style={{ ...font(900), fontSize: 18, color: '#fff', marginTop: 4 }}>Hi {user?.name ?? '同学'}，今天想吃点什么？</T>
          <T style={{ ...font(600), fontSize: 13, color: 'rgba(255,255,255,0.9)', marginTop: 4 }}>告诉我预算、口味、忌口或者赶不赶时间，我会结合各窗口实时排队帮你挑，还能直接加进购物车。</T>
        </Animated.View>
        {msgs.length === 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {suggestions.map((s, i) => (
              <Pressy key={s} dataSet={{ demo: `ai-suggest-${i}` }} onPress={() => send(s)} scaleTo={0.92} style={[styles.suggest, shadow(1)]}>
                <T style={{ ...font(700), fontSize: 13, color: C.ink }}>{s}</T>
              </Pressy>
            ))}
          </View>
        )}

        {msgs.map((m) => m.role === 'user' ? (
          <Animated.View key={m.id} entering={FadeInUp.springify().damping(16)} dataSet={{ demo: 'ai-message', role: 'user', state: 'done' }} style={styles.userBubble}>
            <T style={{ ...font(700), fontSize: 14.5, color: '#fff', lineHeight: 21 }}>{textOf(m)}</T>
          </Animated.View>
        ) : (
          <View key={m.id} dataSet={{ demo: 'ai-message', role: 'assistant', state: m.state }} style={{ gap: 8, alignItems: 'stretch' }}>
            {m.parts.map((p, i) => {
              if (p.kind === 'tool') return <ToolChip key={i} part={p} />;
              if (p.kind === 'dishes') return <DishCards key={i} part={p} onAdd={addDish} added={added} />;
              if (p.kind === 'shops') return <ShopWaits key={i} part={p} />;
              if (p.kind === 'cart') return <CartCard key={i} part={p} />;
              if (p.kind === 'error') return (
                <View key={i} dataSet={{ demo: 'ai-error' }} style={[styles.botBubble, { backgroundColor: '#FFF0EC' }]}>
                  <T v="body" color={C.tomatoDark}>😵 {p.message}</T>
                </View>
              );
              return (
                <Animated.View key={i} entering={FadeInUp.duration(200)} dataSet={{ demo: 'ai-text' }} style={[styles.botBubble, shadow(1)]}>
                  <T v="body" style={{ fontSize: 14.5, lineHeight: 22, color: C.charcoal }}>{p.text}{m.state === 'streaming' && i === m.parts.length - 1 ? ' ▍' : ''}</T>
                </Animated.View>
              );
            })}
            {m.state === 'streaming' && (m.parts.length === 0 || m.parts[m.parts.length - 1].kind !== 'text') && <Thinking since={m.startedAt} />}
          </View>
        ))}
      </ScrollView>

      <View style={[styles.inputBar, shadow(2), { paddingBottom: insets.bottom + 10 }]}>
        <TextInput dataSet={{ demo: 'ai-input' }} value={text} onChangeText={setText} placeholder="比如：20 块以内，不要太辣，12 点前能取" placeholderTextColor={C.faint}
          style={styles.input} onSubmitEditing={() => send(text)} returnKeyType="send" editable={!busy} />
        <Pressy dataSet={{ demo: 'ai-send', busy: busy ? 'true' : 'false' }} disabled={busy || !text.trim()} onPress={() => send(text)} scaleTo={0.85}
          style={[styles.send, (busy || !text.trim()) && { backgroundColor: C.faint }]}>
          <Ionicons name={busy ? 'hourglass' : 'arrow-up'} size={20} color="#fff" />
        </Pressy>
      </View>
      <DishSheet dishId={sheetDish} open={sheetDish != null} onClose={() => setSheetDish(null)} onAdded={() => sheetDish != null && setAdded((s) => new Set(s).add(sheetDish))} />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingBottom: 8, gap: 8 },
  welcome: { borderRadius: R.xl, padding: 16, overflow: 'hidden' },
  suggest: { backgroundColor: C.card, borderRadius: R.pill, paddingHorizontal: 14, paddingVertical: 9 },
  userBubble: { alignSelf: 'flex-end', maxWidth: '82%', backgroundColor: C.tomato, borderRadius: R.lg, borderBottomRightRadius: 6, paddingHorizontal: 14, paddingVertical: 10 },
  botBubble: { alignSelf: 'flex-start', maxWidth: '92%', backgroundColor: C.card, borderRadius: R.lg, borderBottomLeftRadius: 6, paddingHorizontal: 14, paddingVertical: 10 },
  inputBar: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.card, paddingHorizontal: 14, paddingTop: 10, borderTopLeftRadius: R.xl, borderTopRightRadius: R.xl },
  input: { flex: 1, height: 46, borderRadius: R.pill, backgroundColor: C.cream, paddingHorizontal: 16, ...font(700), fontSize: 14.5, color: C.charcoal, outlineStyle: 'none' } as object,
  send: { width: 46, height: 46, borderRadius: 23, backgroundColor: C.tomato, alignItems: 'center', justifyContent: 'center' },
});
