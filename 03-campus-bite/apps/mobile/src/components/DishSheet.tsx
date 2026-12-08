import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { api, errorMessage } from '@/lib/api';
import { yuan } from '@/lib/format';
import { C, R, font } from '@/lib/theme';
import { useToast } from '@/lib/toast';
import type { Cart, Dish, OptionGroup, Selection } from '@/lib/types';
import { Img } from './Img';
import { Pressy } from './Pressy';
import { Sheet } from './Sheet';
import { Stepper } from './Stepper';
import { T } from './T';
import { Button, Tag } from './ui';

function defaults(groups: OptionGroup[]): Selection {
  const sel: Selection = {};
  for (const g of groups) {
    if (g.type === 'single') sel[g.name] = [g.default || g.choices[0]?.name].filter(Boolean) as string[];
    else sel[g.name] = [];
  }
  return sel;
}

/** Customisation sheet (规格 / 辣度 / 加料 …) with live price. Accepts a dish or just its id. */
export function DishSheet({ dish: given, dishId, open, onClose, onAdded }: { dish?: Dish | null; dishId?: number | null; open: boolean; onClose: () => void; onAdded?: () => void }) {
  const fetched = useQuery({ queryKey: ['dish', dishId], queryFn: () => api.get<Dish>(`/dishes/${dishId}`), enabled: open && !given && !!dishId });
  const dish = given ?? fetched.data ?? null;
  if (!open) return null;
  if (!dish) {
    return (
      <Sheet open onClose={onClose} demo="dish-sheet">
        <T v="small" style={{ padding: 30, textAlign: 'center' }}>{fetched.error ? errorMessage(fetched.error) : '加载中…'}</T>
      </Sheet>
    );
  }
  return <DishSheetBody key={dish.id} dish={dish} onClose={onClose} onAdded={onAdded} />;
}

function DishSheetBody({ dish, onClose, onAdded }: { dish: Dish; onClose: () => void; onAdded?: () => void }) {
  const [sel, setSel] = useState<Selection>(() => defaults(dish.options));
  const [qty, setQty] = useState(1);
  const qc = useQueryClient();
  const toast = useToast();

  const unit = useMemo(() => {
    let p = dish.price_cents;
    for (const g of dish.options) for (const c of g.choices) if (sel[g.name]?.includes(c.name)) p += c.price_cents;
    return p;
  }, [dish, sel]);

  const toggle = (g: OptionGroup, name: string) => {
    setSel((s) => {
      const cur = s[g.name] ?? [];
      if (g.type === 'single') return { ...s, [g.name]: [name] };
      if (cur.includes(name)) return { ...s, [g.name]: cur.filter((x) => x !== name) };
      if (g.max && cur.length >= g.max) return { ...s, [g.name]: [...cur.slice(1), name] };
      return { ...s, [g.name]: [...cur, name] };
    });
  };

  // Optimistic: close immediately, then reconcile with the server's cart.
  const submit = () => {
    onClose();
    api.post<{ cart: Cart }>('/cart/items', { dish_id: dish.id, qty, options: sel })
      .then((res) => {
        qc.setQueryData(['cart'], res.cart);
        toast({ title: '已加入购物车', message: `${dish.name} × ${qty}`, emoji: '🛒', tone: 'success', duration: 1600 });
        onAdded?.();
      })
      .catch((e) => toast({ title: '加购失败', message: errorMessage(e), tone: 'error' }));
  };

  return (
    <Sheet open onClose={onClose} demo="dish-sheet" footer={
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <T v="caption" numberOfLines={1}>已选 {Object.values(sel).flat().join(' / ') || '默认'}</T>
          <T style={{ ...font(800, true), fontSize: 24, color: C.tomato, lineHeight: 30 }} dataSet={{ demo: 'sheet-price' }}>¥{yuan(unit * qty)}</T>
        </View>
        <Stepper qty={qty} onChange={(n) => setQty(Math.max(1, Math.min(20, n)))} demo="sheet-qty" />
        <Button title="加入购物车" demo="sheet-add" small disabled={dish.is_sold_out} onPress={submit} style={{ height: 44, paddingHorizontal: 18 }} />
      </View>
    }>
      <View>
        <View style={{ flexDirection: 'row', gap: 14 }}>
          <Img src={dish.image} seed={dish.id} style={{ width: 96, height: 96, borderRadius: R.lg }} />
          <View style={{ flex: 1, gap: 4 }}>
            <T v="h3">{dish.name}</T>
            <T v="small" numberOfLines={3}>{dish.description}</T>
            <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap' }}>
              {dish.tags.slice(0, 3).map((t) => <Tag key={t} label={t} />)}
              {dish.calories > 0 && <Tag label={`${dish.calories} kcal`} color={C.basil} bg={C.basilSoft} />}
            </View>
          </View>
        </View>
        {dish.options.map((g) => (
          <View key={g.name} style={{ marginTop: 18 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
              <T v="title">{g.name}</T>
              <T v="caption">{g.type === 'single' ? '单选' : `可多选${g.max ? `，最多 ${g.max} 项` : ''}`}</T>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {g.choices.map((c) => {
                const on = sel[g.name]?.includes(c.name) ?? false;
                return (
                  <Pressy key={c.name} dataSet={{ demo: `opt-${c.name}`, active: on ? 'true' : 'false' }} scaleTo={0.9} onPress={() => toggle(g, c.name)}
                    style={[styles.opt, on && styles.optOn]}>
                    <T style={{ ...font(on ? 800 : 700), fontSize: 13, color: on ? C.tomato : C.ink }}>{c.name}</T>
                    {c.price_cents > 0 && <T style={{ ...font(700), fontSize: 11.5, color: on ? C.tomato : C.muted }}>+¥{yuan(c.price_cents)}</T>}
                  </Pressy>
                );
              })}
            </View>
          </View>
        ))}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  opt: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 14, height: 36, borderRadius: R.md, backgroundColor: C.card, borderWidth: 1.5, borderColor: C.line },
  optOn: { backgroundColor: C.tomatoSoft, borderColor: C.tomato },
});
