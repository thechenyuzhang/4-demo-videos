# 食刻 CampusBite · 商家中心 (merchant console)

React 19 + Vite 8 + TypeScript 7 + Tailwind CSS v4 + shadcn/ui + TanStack Query + Recharts.
Runs on **http://127.0.0.1:4301** against the Go API on `:4302`.

```bash
npm install
npm run dev        # vite on 127.0.0.1:4301 (strict port)
npm run typecheck  # tsc -b --noEmit
npm run lint       # oxlint --deny-warnings src
npm run build      # tsc -b && vite build → dist/
npm run preview    # serve dist/ on :4301
```

Demo login: any of `chuanxiang · mianshi · qingzhen · greenbowl · siplab · shenye` / `merchant123`
(the login page pre-fills `chuanxiang`, and the account menu switches shops in one click).

## API URL

Resolved in this order (see `src/lib/config.ts`):

1. `window.__CAMPUSBITE_CONFIG__.apiUrl` from `/config.js` — written at container start from `$API_URL`
   (`deploy/docker/web/40-campusbite-config.sh`), so one image works in every environment;
2. `VITE_API_URL` at build time;
3. `http://localhost:4302`.

## Pages

| Route        | Page        | Highlights |
|--------------|-------------|------------|
| `/login`     | 登录        | 6 demo shops, prefilled account |
| `/`          | 实时订单看板 | Kanban 新订单 → 已接单 → 制作中 → 待取餐 (+ 今日已完成); WebSocket push with reconnect + refetch, NEW highlight, toast, Web Audio chime; reject with reason presets and refund |
| `/menu`      | 菜单管理    | Inline price edit (Enter saves), sold-out switch, create/edit dialog with image gallery & option templates, categories |
| `/store`     | 门店设置    | Open/pause, prep capacity, avg prep minutes, notice; live wait preview `(⌊queue ÷ capacity⌋ + 1) × avgPrep`, batch visualisation, student-side shop card |
| `/analytics` | 经营分析    | KPIs vs same time yesterday, hourly today vs yesterday, 14-day trend, top dishes, ratings, payment & status mix |
| `/reviews`   | 评价管理    | Summary, filters, quick-reply templates, live insert on `review.created` |
| `/ops`       | 云原生运维  | `/metrics` parsed in the browser every 3 s (req/s, 5xx, p50/p95 from histogram deltas, in-flight, WS, goroutines, heap, cache hit, events), dependency health, `/healthz` `/readyz` probes, per-route traffic, deployment topology |

## Container

`Dockerfile` (build context = `03-campus-bite/`, as used by `deploy/docker-compose.yml`):
node build stage → `nginxinc/nginx-unprivileged` serving `dist/` on `:8080` with the shared
`deploy/docker/web/nginx.conf`. `Dockerfile.dockerignore` keeps the context to this app + `deploy/docker/web/`.

```bash
docker build -f apps/merchant/Dockerfile -t campusbite/merchant:local .   # from 03-campus-bite/
```

## Demo automation

Every interactive element carries a stable `data-demo` attribute (e.g. `nav-board`, `order-card[data-order-id]`,
`order-accept`, `dish-row[data-dish-id] [data-demo=dish-price]`, `store-capacity-inc`, `review-reply-submit`).
