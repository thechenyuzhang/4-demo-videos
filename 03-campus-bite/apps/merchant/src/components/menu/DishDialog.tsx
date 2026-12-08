import { useQuery } from '@tanstack/react-query'
import { Check, ImageOff, Plus, X } from 'lucide-react'
import { useState } from 'react'
import { FoodImage } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { api } from '@/lib/api'
import type { Category, Dish, DishInput, OptionGroup } from '@/lib/types'
import { cn } from '@/lib/utils'

const TAG_SUGGESTIONS = ['招牌', '新品', '素食', '不辣', '低脂', '高蛋白', '清真', '性价比', '量大', '饮品']
const SPICY = ['不辣', '微辣', '中辣', '特辣']

const OPTION_TEMPLATES: OptionGroup[] = [
  { name: '辣度', type: 'single', required: true, default: '微辣', choices: ['不辣', '微辣', '中辣', '特辣'].map((n) => ({ name: n, price_cents: 0 })) },
  { name: '规格', type: 'single', required: true, default: '标准', choices: [{ name: '标准', price_cents: 0 }, { name: '大份', price_cents: 300 }] },
  { name: '加料', type: 'multi', required: false, max: 3, choices: [{ name: '加米饭', price_cents: 150 }, { name: '加煎蛋', price_cents: 200 }, { name: '加肉', price_cents: 500 }] },
  { name: '甜度', type: 'single', required: true, default: '五分糖', choices: ['全糖', '七分糖', '五分糖', '三分糖', '不另外加糖'].map((n) => ({ name: n, price_cents: 0 })) },
  { name: '温度', type: 'single', required: true, default: '少冰', choices: ['正常冰', '少冰', '去冰', '温热'].map((n) => ({ name: n, price_cents: 0 })) },
]

export function DishDialog({
  open,
  onOpenChange,
  dish,
  categories,
  defaultCategoryId,
  onSubmit,
  pending,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  dish: Dish | null
  categories: Category[]
  defaultCategoryId?: number
  onSubmit: (input: DishInput) => void
  pending: boolean
}) {
  const images = useQuery({ queryKey: ['images'], queryFn: api.images, staleTime: 300000, enabled: open })
  const [name, setName] = useState(dish?.name ?? '')
  const [description, setDescription] = useState(dish?.description ?? '')
  const [categoryId, setCategoryId] = useState<string>(String(dish?.category_id ?? defaultCategoryId ?? categories[0]?.id ?? ''))
  const [price, setPrice] = useState(dish ? (dish.price_cents / 100).toFixed(2) : '')
  const [orig, setOrig] = useState(dish?.original_price_cents ? (dish.original_price_cents / 100).toFixed(2) : '')
  const [spicy, setSpicy] = useState(dish?.spicy ?? 0)
  const [calories, setCalories] = useState(String(dish?.calories ?? ''))
  const [tags, setTags] = useState<string[]>(dish?.tags ?? [])
  const [image, setImage] = useState(dish?.image ?? '')
  const [options, setOptions] = useState<OptionGroup[]>(dish?.options ?? [])
  const [soldOut, setSoldOut] = useState(dish?.is_sold_out ?? false)
  const [error, setError] = useState('')

  const toggleTag = (t: string) => setTags((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]))

  const submit = () => {
    const p = Math.round(parseFloat(price) * 100)
    if (!name.trim()) return setError('请填写菜品名称')
    if (!Number.isFinite(p) || p <= 0) return setError('请填写正确的价格')
    const o = orig ? Math.round(parseFloat(orig) * 100) : null
    setError('')
    onSubmit({
      name: name.trim(),
      description: description.trim(),
      category_id: categoryId ? Number(categoryId) : null,
      price_cents: p,
      original_price_cents: o && o > p ? o : dish ? -1 : null,
      spicy,
      calories: Number(calories) || 0,
      tags,
      image,
      options,
      is_sold_out: soldOut,
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl" data-demo="dish-dialog">
        <DialogHeader>
          <DialogTitle>{dish ? `编辑菜品 · ${dish.name}` : '新建菜品'}</DialogTitle>
          <DialogDescription>保存后学生端菜单将通过 Redis Pub/Sub 实时更新。</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="dish-name">菜品名称</Label>
              <Input id="dish-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="例如：招牌红烧肉饭" data-demo="dish-form-name" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dish-desc">描述</Label>
              <Textarea id="dish-desc" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="一句话介绍口味与食材" data-demo="dish-form-desc" />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>分类</Label>
                <Select value={categoryId} onValueChange={setCategoryId}>
                  <SelectTrigger className="w-full" data-demo="dish-form-category">
                    <SelectValue placeholder="选择分类" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.filter((c) => c.id > 0).map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        {c.icon} {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="dish-price">售价 (¥)</Label>
                <Input id="dish-price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} className="num" data-demo="dish-form-price" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="dish-orig">原价 (¥，可选)</Label>
                <Input id="dish-orig" inputMode="decimal" value={orig} onChange={(e) => setOrig(e.target.value)} className="num" />
              </div>
            </div>
            <div className="grid grid-cols-[1fr_120px] gap-3">
              <div className="space-y-1.5">
                <Label>辣度</Label>
                <div className="flex gap-1.5">
                  {SPICY.map((s, i) => (
                    <button
                      type="button"
                      key={s}
                      onClick={() => setSpicy(i)}
                      className={cn(
                        'h-8 flex-1 rounded-md border text-xs transition-colors',
                        spicy === i ? 'border-tomato bg-tomato-50 font-medium text-tomato-700' : 'border-slate-200 text-slate-600 hover:bg-slate-50',
                      )}
                    >
                      {i > 0 ? '🌶️'.repeat(i) : ''} {s}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="dish-cal">热量 (kcal)</Label>
                <Input id="dish-cal" inputMode="numeric" value={calories} onChange={(e) => setCalories(e.target.value)} className="num" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>标签</Label>
              <div className="flex flex-wrap gap-1.5">
                {TAG_SUGGESTIONS.map((t) => (
                  <button
                    type="button"
                    key={t}
                    onClick={() => toggleTag(t)}
                    className={cn(
                      'rounded-full border px-2.5 py-0.5 text-xs transition-colors',
                      tags.includes(t) ? 'border-tomato bg-tomato text-white' : 'border-slate-200 text-slate-600 hover:border-slate-300',
                    )}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>规格 / 加料</Label>
              <div className="flex flex-wrap gap-1.5">
                {options.map((g) => (
                  <span key={g.name} className="inline-flex items-center gap-1 rounded-md bg-slate-100 py-1 pr-1 pl-2 text-xs text-slate-700">
                    <b className="font-medium">{g.name}</b>
                    <span className="text-slate-500">{g.choices.map((c) => c.name).join(' / ')}</span>
                    <button type="button" onClick={() => setOptions((o) => o.filter((x) => x.name !== g.name))} className="rounded p-0.5 hover:bg-slate-200">
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
                {OPTION_TEMPLATES.filter((t) => !options.some((o) => o.name === t.name)).map((t) => (
                  <button
                    type="button"
                    key={t.name}
                    onClick={() => setOptions((o) => [...o, t])}
                    className="inline-flex items-center gap-1 rounded-md border border-dashed border-slate-300 px-2 py-1 text-xs text-slate-500 hover:border-tomato hover:text-tomato"
                  >
                    <Plus className="size-3" /> {t.name}
                  </button>
                ))}
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={soldOut} onCheckedChange={setSoldOut} className="data-checked:bg-rose-500" /> 标记为售罄
            </label>
          </div>
          <div className="space-y-1.5">
            <Label>菜品图片</Label>
            <FoodImage src={image} alt={name || '新菜品'} className="aspect-square w-full rounded-lg" />
            <div className="scrollbar-thin grid max-h-56 grid-cols-4 gap-1.5 overflow-y-auto rounded-lg border border-slate-200 p-1.5" data-demo="dish-image-gallery">
              <button
                type="button"
                onClick={() => setImage('')}
                className={cn('flex aspect-square items-center justify-center rounded bg-slate-100 text-slate-400', !image && 'ring-2 ring-tomato')}
                title="不使用图片"
              >
                <ImageOff className="size-4" />
              </button>
              {(images.data ?? []).map((src) => (
                <button type="button" key={src} onClick={() => setImage(src)} className={cn('relative overflow-hidden rounded', image === src && 'ring-2 ring-tomato')}>
                  <FoodImage src={src} alt={src.split('/').pop() ?? ''} className="aspect-square w-full" />
                  {image === src && (
                    <span className="absolute inset-0 flex items-center justify-center bg-tomato/30 text-white">
                      <Check className="size-4" />
                    </span>
                  )}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-400">图库来自本地 AI 生成的菜品摄影（SDXL-Turbo）</p>
          </div>
        </div>
        {error && <p className="text-sm text-rose-600">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button onClick={submit} disabled={pending} data-demo="dish-form-save">
            {dish ? '保存修改' : '创建菜品'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
