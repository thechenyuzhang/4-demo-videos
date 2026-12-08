import { useMutation, useQueryClient } from '@tanstack/react-query'
import { FolderPlus, Pencil, Plus, Search, Trash2, UtensilsCrossed } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { toast } from 'sonner'
import { EmptyState, FoodImage, PageHeader } from '@/components/common'
import { DishDialog } from '@/components/menu/DishDialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { useMenu } from '@/hooks/queries'
import { api } from '@/lib/api'
import { yuan } from '@/lib/format'
import type { Category, Dish, DishInput } from '@/lib/types'
import { cn } from '@/lib/utils'

function patchDish(cats: Category[] | undefined, d: Dish): Category[] | undefined {
  return cats?.map((c) => ({ ...c, dishes: c.dishes.map((x) => (x.id === d.id ? d : x)) }))
}

function useDishMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: DishInput; label: string }) => api.updateDish(id, input),
    onSuccess: (d, { label }) => {
      qc.setQueryData<Category[]>(['menu'], (prev) => patchDish(prev, d))
      toast.success(label, { description: '学生端菜单已实时同步' })
    },
    onError: (e: Error) => toast.error(e.message),
  })
}

function PriceCell({ dish, onSave }: { dish: Dish; onSave: (cents: number) => void }) {
  const [value, setValue] = useState((dish.price_cents / 100).toFixed(2))
  const [flash, setFlash] = useState(false)
  const last = useRef(dish.price_cents)
  useEffect(() => {
    if (dish.price_cents !== last.current) {
      last.current = dish.price_cents
      setValue((dish.price_cents / 100).toFixed(2))
      setFlash(true)
      const t = setTimeout(() => setFlash(false), 1200)
      return () => clearTimeout(t)
    }
  }, [dish.price_cents])

  const commit = () => {
    const cents = Math.round(parseFloat(value) * 100)
    if (!Number.isFinite(cents) || cents <= 0) {
      setValue((dish.price_cents / 100).toFixed(2))
      toast.error('请输入正确的价格')
      return
    }
    if (cents !== dish.price_cents) onSave(cents)
  }
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      commit()
      e.currentTarget.blur()
    } else if (e.key === 'Escape') {
      setValue((dish.price_cents / 100).toFixed(2))
      e.currentTarget.blur()
    }
  }
  return (
    <div className="flex items-center">
      <span className="mr-1 text-xs text-slate-400">¥</span>
      <Input
        value={value}
        inputMode="decimal"
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={onKey}
        onBlur={commit}
        data-demo="dish-price"
        className={cn(
          'num h-8 w-20 border-transparent bg-transparent px-1.5 font-semibold text-slate-900 shadow-none transition-colors hover:border-slate-200 focus-visible:border-tomato focus-visible:bg-white',
          flash && 'bg-basil-50 text-basil-700',
        )}
      />
    </div>
  )
}

function Spicy({ level }: { level: number }) {
  if (level === 0) return <span className="text-xs text-slate-400">不辣</span>
  return <span className="text-xs tracking-tighter">{'🌶️'.repeat(level)}</span>
}

function CategoryDialog({
  open,
  onOpenChange,
  category,
  onSave,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  category: Category | null
  onSave: (name: string, icon: string) => void
}) {
  const [name, setName] = useState(category?.name ?? '')
  const [icon, setIcon] = useState(category?.icon ?? '🍽️')
  const icons = ['🍽️', '🔥', '🍚', '🍜', '🥟', '🥗', '🧋', '☕', '🍢', '🥬', '🐑', '🍱', '🥤', '🍰']
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm" data-demo="category-dialog">
        <DialogHeader>
          <DialogTitle>{category ? '重命名分类' : '新建分类'}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="分类名称，例如：今日特价" data-demo="category-name" autoFocus />
          <div className="flex flex-wrap gap-1.5">
            {icons.map((i) => (
              <button
                type="button"
                key={i}
                onClick={() => setIcon(i)}
                className={cn('flex size-8 items-center justify-center rounded-md text-lg', icon === i ? 'bg-tomato-50 ring-2 ring-tomato' : 'hover:bg-slate-100')}
              >
                {i}
              </button>
            ))}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button disabled={!name.trim()} onClick={() => onSave(name.trim(), icon)} data-demo="category-save">
            保存
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default function MenuPage() {
  const qc = useQueryClient()
  const menu = useMenu()
  const update = useDishMutation()
  const [q, setQ] = useState('')
  const [dishDialog, setDishDialog] = useState<{ dish: Dish | null; categoryId?: number } | null>(null)
  const [catDialog, setCatDialog] = useState<{ category: Category | null } | null>(null)
  const [confirm, setConfirm] = useState<{ kind: 'dish'; dish: Dish } | { kind: 'category'; category: Category } | null>(null)
  const cats = useMemo(() => menu.data ?? [], [menu.data])

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase()
    if (!t) return cats
    return cats
      .map((c) => ({ ...c, dishes: c.dishes.filter((d) => (d.name + d.description + d.tags.join('')).toLowerCase().includes(t)) }))
      .filter((c) => c.dishes.length > 0)
  }, [cats, q])

  const stats = useMemo(() => {
    const all = cats.flatMap((c) => c.dishes)
    return { total: all.length, soldOut: all.filter((d) => d.is_sold_out).length, sales: all.reduce((s, d) => s + d.monthly_sales, 0) }
  }, [cats])

  const saveDish = useMutation({
    mutationFn: async (input: DishInput) =>
      dishDialog?.dish ? api.updateDish(dishDialog.dish.id, input) : api.createDish(input),
    onSuccess: (d) => {
      toast.success(dishDialog?.dish ? `已保存「${d.name}」` : `已上架「${d.name}」`, { description: '学生端菜单已实时同步' })
      setDishDialog(null)
      void qc.invalidateQueries({ queryKey: ['menu'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const saveCategory = useMutation({
    mutationFn: async ({ name, icon }: { name: string; icon: string }) =>
      catDialog?.category ? api.updateCategory(catDialog.category.id, name, icon) : api.createCategory(name, icon),
    onSuccess: () => {
      toast.success('分类已保存')
      setCatDialog(null)
      void qc.invalidateQueries({ queryKey: ['menu'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const remove = useMutation({
    mutationFn: async () => {
      if (!confirm) return
      if (confirm.kind === 'dish') await api.deleteDish(confirm.dish.id)
      else await api.deleteCategory(confirm.category.id)
    },
    onSuccess: () => {
      toast.success(confirm?.kind === 'dish' ? `已下架「${confirm.dish.name}」` : '分类已删除')
      setConfirm(null)
      void qc.invalidateQueries({ queryKey: ['menu'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  return (
    <div className="p-6" data-demo="menu-page">
      <PageHeader
        title="菜单管理"
        description={`共 ${stats.total} 道菜 · ${stats.soldOut} 道售罄 · 近 30 天售出 ${stats.sales.toLocaleString()} 份 — 改价、售罄实时推送到学生端`}
        actions={
          <>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-slate-400" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索菜品" className="h-9 w-48 bg-white pl-8" data-demo="menu-search" />
            </div>
            <Button variant="outline" className="h-9" onClick={() => setCatDialog({ category: null })} data-demo="category-create">
              <FolderPlus /> 新建分类
            </Button>
            <Button className="h-9" onClick={() => setDishDialog({ dish: null })} data-demo="dish-create">
              <Plus /> 新建菜品
            </Button>
          </>
        }
      />

      {cats.length > 1 && !q && (
        <div className="sticky top-0 z-10 -mx-6 mb-4 flex gap-1.5 overflow-x-auto bg-canvas/95 px-6 py-2 backdrop-blur">
          {cats.map((c) => (
            <a
              key={c.id}
              href={`#cat-${c.id}`}
              className="shrink-0 rounded-full bg-white px-3 py-1 text-xs text-slate-600 ring-1 ring-slate-200 hover:text-tomato hover:ring-tomato/40"
            >
              {c.icon} {c.name} <span className="num text-slate-400">{c.dishes.length}</span>
            </a>
          ))}
        </div>
      )}

      {menu.isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-40 w-full rounded-xl" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState icon={<UtensilsCrossed className="size-5" />} title={q ? '没有匹配的菜品' : '还没有菜品'} hint="点击「新建菜品」上架第一道菜" />
      ) : (
        <div className="space-y-5">
          {filtered.map((c) => (
            <section key={c.id} id={`cat-${c.id}`} className="scroll-mt-14 overflow-hidden rounded-xl border border-slate-200 bg-white" data-demo="category-section" data-category-id={c.id}>
              <header className="flex items-center gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5">
                <span className="text-lg">{c.icon}</span>
                <h2 className="text-sm font-semibold text-slate-800">{c.name}</h2>
                <span className="num text-xs text-slate-400">{c.dishes.length} 道</span>
                {c.id > 0 && (
                  <div className="ml-auto flex items-center gap-1">
                    <Button size="xs" variant="ghost" onClick={() => setDishDialog({ dish: null, categoryId: c.id })}>
                      <Plus /> 添加
                    </Button>
                    <Button size="icon-xs" variant="ghost" title="重命名" onClick={() => setCatDialog({ category: c })} data-demo="category-rename">
                      <Pencil />
                    </Button>
                    <Button size="icon-xs" variant="ghost" title="删除分类" className="text-slate-400 hover:text-rose-600" onClick={() => setConfirm({ kind: 'category', category: c })} data-demo="category-delete">
                      <Trash2 />
                    </Button>
                  </div>
                )}
              </header>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-[11px] font-medium tracking-wide text-slate-400 uppercase">
                    <th className="py-2 pl-4 font-medium">菜品</th>
                    <th className="w-28 py-2 font-medium">售价</th>
                    <th className="w-20 py-2 font-medium">辣度</th>
                    <th className="w-44 py-2 font-medium">标签</th>
                    <th className="w-20 py-2 text-right font-medium">月售</th>
                    <th className="w-24 py-2 text-center font-medium">售罄</th>
                    <th className="w-20 py-2 pr-4 text-right font-medium">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {c.dishes.map((d) => (
                    <tr
                      key={d.id}
                      data-demo="dish-row"
                      data-dish-id={d.id}
                      data-dish-name={d.name}
                      className={cn('group transition-colors hover:bg-slate-50/80', d.is_sold_out && 'bg-slate-50/60')}
                    >
                      <td className="py-2 pl-4">
                        <div className="flex items-center gap-3">
                          <div className="relative">
                            <FoodImage src={d.image} alt={d.name} className={cn('size-12 shrink-0 rounded-lg', d.is_sold_out && 'grayscale')} />
                            {d.is_sold_out && (
                              <span className="absolute inset-0 flex items-center justify-center rounded-lg bg-slate-900/45 text-[10px] font-semibold text-white">售罄</span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className={cn('truncate font-medium text-slate-900', d.is_sold_out && 'text-slate-400 line-through')}>{d.name}</div>
                            <div className="max-w-md truncate text-xs text-slate-500">{d.description}</div>
                            {d.options.length > 0 && (
                              <div className="mt-0.5 truncate text-[11px] text-slate-400">规格：{d.options.map((o) => o.name).join(' · ')}</div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-2">
                        <PriceCell
                          dish={d}
                          onSave={(cents) => update.mutate({ id: d.id, input: { price_cents: cents }, label: `「${d.name}」已改价为 ${yuan(cents)}` })}
                        />
                        {d.original_price_cents && <div className="num pl-4 text-[11px] text-slate-400 line-through">{yuan(d.original_price_cents)}</div>}
                      </td>
                      <td className="py-2">
                        <Spicy level={d.spicy} />
                      </td>
                      <td className="py-2">
                        <div className="flex flex-wrap gap-1">
                          {d.tags.slice(0, 3).map((t) => (
                            <span
                              key={t}
                              className={cn(
                                'rounded px-1.5 py-0.5 text-[11px]',
                                t === '招牌' ? 'bg-tomato-50 text-tomato-700' : t === '新品' ? 'bg-saffron-50 text-saffron-700' : 'bg-slate-100 text-slate-600',
                              )}
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="num py-2 text-right text-slate-700">{d.monthly_sales.toLocaleString()}</td>
                      <td className="py-2 text-center">
                        <Switch
                          checked={d.is_sold_out}
                          data-demo="dish-soldout"
                          className="data-checked:bg-rose-500"
                          onCheckedChange={(v) =>
                            update.mutate({ id: d.id, input: { is_sold_out: v }, label: v ? `「${d.name}」已标记售罄` : `「${d.name}」已恢复供应` })
                          }
                        />
                      </td>
                      <td className="py-2 pr-4 text-right">
                        <div className="flex justify-end gap-0.5 opacity-70 transition-opacity group-hover:opacity-100">
                          <Button size="icon-sm" variant="ghost" title="编辑" onClick={() => setDishDialog({ dish: d })} data-demo="dish-edit">
                            <Pencil />
                          </Button>
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            title="下架删除"
                            className="text-slate-400 hover:text-rose-600"
                            onClick={() => setConfirm({ kind: 'dish', dish: d })}
                            data-demo="dish-delete"
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {c.dishes.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-xs text-slate-400">
                        这个分类下还没有菜品
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </section>
          ))}
        </div>
      )}

      {dishDialog && (
        <DishDialog
          key={dishDialog.dish?.id ?? 'new'}
          open
          onOpenChange={(o) => !o && setDishDialog(null)}
          dish={dishDialog.dish}
          defaultCategoryId={dishDialog.categoryId}
          categories={cats}
          pending={saveDish.isPending}
          onSubmit={(input) => saveDish.mutate(input)}
        />
      )}
      {catDialog && (
        <CategoryDialog
          key={catDialog.category?.id ?? 'new'}
          open
          onOpenChange={(o) => !o && setCatDialog(null)}
          category={catDialog.category}
          onSave={(name, icon) => saveCategory.mutate({ name, icon })}
        />
      )}
      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent data-demo="confirm-delete">
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.kind === 'dish' ? `下架「${confirm.dish.name}」？` : `删除分类「${confirm?.kind === 'category' ? confirm.category.name : ''}」？`}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.kind === 'dish'
                ? '菜品将从学生端菜单移除，历史订单不受影响。'
                : '分类下的菜品会移到「其他」，不会被删除。'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction className="bg-rose-600 hover:bg-rose-600/90" onClick={() => remove.mutate()} data-demo="confirm-delete-ok">
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
