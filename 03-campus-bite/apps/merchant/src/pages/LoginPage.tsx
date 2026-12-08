import { useQuery } from '@tanstack/react-query'
import { Activity, ArrowRight, BarChart3, ChefHat, Loader2, Radio, ServerCog } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { unlockAudio } from '@/lib/sound'
import { cn } from '@/lib/utils'

const FALLBACK_SHOPS = [
  { slug: 'chuanxiang', name: '一食堂川湘窗口', logo: '🌶️' },
  { slug: 'mianshi', name: '二食堂面食坊', logo: '🍜' },
  { slug: 'qingzhen', name: '清真餐厅', logo: '🥙' },
  { slug: 'greenbowl', name: '轻食沙拉 Green Bowl', logo: '🥗' },
  { slug: 'siplab', name: '茶咖小站 Sip Lab', logo: '🧋' },
  { slug: 'shenye', name: '深夜食堂·夜宵烧烤', logo: '🍢' },
]

const FEATURES = [
  { icon: Radio, title: '实时订单', text: 'WebSocket + Redis Pub/Sub，下单即达看板' },
  { icon: BarChart3, title: '经营分析', text: '营业额、分时订单、热销菜品一屏掌握' },
  { icon: ServerCog, title: '云原生运维', text: 'Prometheus 指标、健康探针、依赖状态' },
]

export default function LoginPage() {
  const { login } = useAuth()
  const shops = useQuery({ queryKey: ['shops'], queryFn: api.shops, retry: 1 })
  const [username, setUsername] = useState('chuanxiang')
  const [password, setPassword] = useState('merchant123')
  const [loading, setLoading] = useState(false)
  const list = shops.data?.map((s) => ({ slug: s.slug, name: s.name, logo: s.logo })) ?? FALLBACK_SHOPS

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    unlockAudio() // the login click doubles as the audio-unlock gesture for new-order chimes
    setLoading(true)
    try {
      const s = await login(username.trim(), password)
      toast.success(`欢迎回来，${s.user.name}`)
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="grid min-h-dvh bg-white lg:grid-cols-[1.05fr_1fr]">
      <div className="relative hidden overflow-hidden bg-ink p-12 text-white lg:flex lg:flex-col">
        <div className="pointer-events-none absolute -top-32 -right-32 size-[28rem] rounded-full bg-tomato/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 -left-24 size-[26rem] rounded-full bg-saffron/15 blur-3xl" />
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgb(255_255_255/0.035)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255/0.035)_1px,transparent_1px)] bg-[size:40px_40px]" />
        <div className="relative flex items-center gap-3">
          <div className="flex size-11 items-center justify-center rounded-xl bg-tomato shadow-[0_10px_30px_-10px_rgb(255_90_54)]">
            <ChefHat className="size-6" />
          </div>
          <div>
            <div className="text-lg font-semibold">
              食刻 <span className="text-tomato">CampusBite</span>
            </div>
            <div className="text-xs text-slate-400">商家中心 · Merchant Console</div>
          </div>
        </div>
        <div className="relative mt-auto max-w-lg">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/5 px-3 py-1 text-xs text-slate-300 ring-1 ring-white/10">
            <Activity className="size-3.5 text-basil" /> Cloud Native · Go · Kubernetes
          </div>
          <h1 className="text-4xl leading-tight font-semibold tracking-tight">
            云原生校园点餐平台
            <br />
            <span className="text-slate-400">每一单，都在实时流动。</span>
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-slate-400">
            学生在手机上下单的瞬间，订单就会出现在你的看板上。接单、出餐、核销，学生端进度实时同步。
          </p>
          <div className="mt-8 grid gap-3">
            {FEATURES.map((f) => (
              <div key={f.title} className="flex items-center gap-3 rounded-xl bg-white/[0.04] p-3 ring-1 ring-white/[0.06]">
                <div className="flex size-9 items-center justify-center rounded-lg bg-white/[0.06] text-tomato">
                  <f.icon className="size-[18px]" />
                </div>
                <div>
                  <div className="text-sm font-medium">{f.title}</div>
                  <div className="text-xs text-slate-400">{f.text}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="relative mt-10 text-xs text-slate-500">© 食刻 CampusBite · 项目展示 Demo</div>
      </div>

      <div className="flex items-center justify-center p-6 sm:p-12">
        <form onSubmit={submit} className="w-full max-w-md" data-demo="login-form">
          <div className="mb-8">
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">商家登录</h2>
            <p className="mt-1.5 text-sm text-slate-500">选择一个演示门店，或输入你的商家账号。</p>
          </div>
          <div className="mb-6">
            <Label className="mb-2 text-xs text-slate-500">演示门店（一键切换）</Label>
            <div className="grid grid-cols-2 gap-2" data-demo="login-shops">
              {list.map((s) => (
                <button
                  type="button"
                  key={s.slug}
                  data-demo={`login-shop-${s.slug}`}
                  onClick={() => {
                    setUsername(s.slug)
                    setPassword('merchant123')
                  }}
                  className={cn(
                    'flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-[13px] transition-all',
                    username === s.slug
                      ? 'border-tomato bg-tomato-50 text-slate-900 ring-2 ring-tomato/15'
                      : 'border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50',
                  )}
                >
                  <span className="text-lg">{s.logo}</span>
                  <span className="truncate">{s.name}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="username">商家账号</Label>
              <Input id="username" value={username} onChange={(e) => setUsername(e.target.value)} className="h-10" data-demo="login-username" autoComplete="username" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">密码</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-10"
                data-demo="login-password"
                autoComplete="current-password"
              />
            </div>
          </div>
          <Button type="submit" disabled={loading} className="mt-6 h-11 w-full text-[15px] shadow-[0_8px_20px_-8px_rgb(255_90_54/0.9)]" data-demo="login-submit">
            {loading ? <Loader2 className="animate-spin" /> : null}
            进入商家中心 <ArrowRight />
          </Button>
          <p className="mt-4 text-center text-xs text-slate-400">演示密码统一为 merchant123 · 登录后自动开启新订单提示音</p>
        </form>
      </div>
    </div>
  )
}
