# 食刻 CampusBite · 云原生校园点餐平台

> **Web 与移动端全栈开发 · 云端部署上线**
>
> 下课铃一响就排长队？食刻让同学在手机上提前点好、预约取餐时段，到窗口报取餐码直接拿走。
> 商家端实时接单、调整出餐能力，排队时间会自动重新估算并推送给所有在线学生；「AI 帮我点」
> 用一句大白话就能完成推荐、选规格、加购和去结算。
>
> CampusBite is a cloud-native campus food-ordering platform: a **Go** API (chi · pgx · Redis ·
> WebSocket), an **Expo** student app that ships to iOS, Android and the web from one codebase, a
> **React 19** merchant console, a local-LLM ordering assistant (**Eino + Ollama**), and
> production-style deploy configs (**Docker · Kubernetes · Helm · GitHub Actions**).

| 学生端 · 首页 | 店铺 · 规格弹层 | 订单跟踪 | AI 帮我点 |
|---|---|---|---|
| ![](docs/screenshots/mobile-home.png) | ![](docs/screenshots/mobile-sheet.png) | ![](docs/screenshots/mobile-order.png) | ![](docs/screenshots/mobile-ai.png) |

![商家端 · 实时订单看板](docs/screenshots/merchant-board.png)

---

## 功能 / Features

### 学生端 · Expo App（iOS / Android / Web）
- **首页**：轮播活动、品类入口、附近窗口卡片，每家都带 **实时排队人数 + 预计等待**（WebSocket 推送，数字变化有动画）；按综合 / 出餐最快 / 评分排序。
- **全校搜索**：一次搜遍 6 个窗口、60 道菜，热搜词，结果可直接加购。
- **店铺页**：分类吸顶 + 滚动联动、规格弹层（单选 / 多选 / 加价）、**乐观更新**的购物车、收藏、评价 Tab；商家改价 / 售罄时菜品实时闪烁并标注「刚刚降价 / 售罄」。
- **购物车**：按窗口分组，各自结算。
- **结算**：自动选中最优优惠券、预约取餐时段、备注快捷词、校园卡 / 扫码支付（余额不足自动切换扫码），带刷卡 / 扫码支付动画。
- **订单跟踪**：状态进度条、预计出餐时间、倒计时、排队位次、取餐码 + 二维码；接单 / 开始制作 / 出餐都会弹出实时通知。可取消（自动退款）、确认取餐、再来一单。
- **评价**：星级 + 标签 + 文字；商家回复后实时通知并刷新。
- **我的**：校园卡余额、充值、钱包流水、优惠券、收藏的窗口。
- **AI 帮我点**：本地 **qwen3:4b-instruct-8k**（Ollama，`num_ctx 8192`）+ Eino 工具调用：`recommend`（预算 / 辣度 / 等待 / 饮食限制）、`search_menu`、`estimate_wait`、`add_to_cart`（把「微辣、加个卤蛋」这种口语映射成菜品规格）。NDJSON 流式输出，工具调用、菜品卡、窗口排队卡、购物车卡逐步出现，一键去结算。

### 商家端 · 商家中心
- **实时订单看板**：新订单 / 已接单 / 制作中 / 待取餐 / 今日已完成；新单 NEW 标记 + 提示音；接单、直接制作、出餐、核销、拒单（选择原因，自动退款）；超时高亮。
- **菜单管理**：分类增删改、菜品增删改（图片库）、行内改价、一键售罄，所有改动实时推送到学生端。
- **门店设置**：营业开关、出餐能力（单/批）、平均出餐时长、公告，保存前就能预览新的等待时间。
- **经营分析**：营业额 / 有效订单 / 客单价 / 下单顾客 / 平均出餐 / 拒单 KPI（对比昨日同时段），分时段与近 14 天趋势图，热销菜品 TOP 6。
- **评价管理**：评分分布、标签统计、筛选（待回复 / 差评…），模板回复与「推荐一条」。
- **云原生运维**：健康探针、依赖（Postgres / Redis / Ollama）延迟、实例与运行时信息、关键 Prometheus 指标、部署拓扑。

### 后端 · Go API
- **chi** 路由，REST + **WebSocket**（`/api/v1/ws`），按 `merchant:{id}` / `user:{id}` / `broadcast` 频道广播；事件经 **Redis Pub/Sub** 分发，多副本无需粘性会话。
- **PostgreSQL 17**（pgx v5 手写 SQL，**goose** 迁移），下单是一个事务：锁商家行 · 核销优惠券 · 扣校园卡余额 · 写订单与明细 · 生成取餐码。
- **Redis 7**：读穿缓存（店铺 / 菜单 / 菜品目录，改动即失效）、购物车（Hash）、限流（登录 / 下单 / AI）、Pub/Sub。
- **JWT** 区分 `student` / `merchant` 角色，bcrypt 密码；订单状态机与等待时间估算是纯函数（`internal/domain`），有表驱动测试。
- **可观测性**：`slog` JSON 日志 + 请求 ID、Prometheus `/metrics`、`/healthz` `/readyz`、优雅停机（先摘流量再关闭）；OpenAPI 3.1（`/openapi.yaml`，`/docs` 在线文档）。
- 确定性种子数据：6 个窗口、60 道菜、30 名同学、近 14 天的历史订单与评价；`POST /api/v1/admin/reset` 一键还原演示数据。

---

## 架构 / Architecture

```mermaid
flowchart LR
  subgraph Clients["客户端"]
    S["学生端 · Expo SDK 58<br/>iOS / Android / Web :4300"]
    M["商家端 · React 19 + Vite<br/>:4301"]
  end
  subgraph API["Go API :4302 (chi)"]
    H["REST handlers<br/>JWT · 限流 · CORS"]
    WS["WebSocket Hub"]
    SV["service<br/>下单 · 购物车 · 菜单 · 评价"]
    AI["AI 帮我点<br/>Eino ChatModel + tools"]
    OBS["/metrics · /healthz · /readyz<br/>/openapi.yaml"]
  end
  PG[("PostgreSQL 17<br/>goose migrations")]
  R[("Redis 7<br/>cache · cart · rate limit · pub/sub")]
  O["Ollama<br/>qwen3:4b-instruct-8k · num_ctx 8192"]

  S -- "HTTPS · NDJSON stream" --> H
  M -- HTTPS --> H
  S <-. "WSS 实时事件" .-> WS
  M <-. "WSS 新订单 / 评价" .-> WS
  H --> SV
  H --> AI
  AI -- "tool calls" --> SV
  AI --> O
  SV --> PG
  SV --> R
  SV -- "publish cb:events:*" --> R
  R -- subscribe --> WS
```

### 部署 / Deployment

```mermaid
flowchart LR
  subgraph CI["GitHub Actions"]
    C1["ci.yml<br/>go test -race · lint · typecheck · build<br/>validate.sh · docker build"]
    C2["cd.yml (CD_ENABLED)<br/>multi-arch images + SBOM → GHCR<br/>helm upgrade staging → prod"]
  end
  subgraph K8s["Kubernetes · namespace campusbite"]
    I["Ingress-NGINX<br/>TLS · WebSocket / stream timeouts"]
    W1["mobile-web<br/>nginx :8080"]
    W2["merchant<br/>nginx :8080"]
    A["campusbite-api × N<br/>HPA 2–10 · PDB"]
    J[["migrate<br/>init container / Helm hook"]]
  end
  PG[("Managed PostgreSQL")]
  R[("Managed Redis")]
  O["Ollama (GPU node / self-hosted)"]
  P["Prometheus<br/>ServiceMonitor + alerts"]
  C1 --> C2 --> K8s
  I --> W1 & W2
  I -->|"/api · /api/v1/ws"| A
  A --> PG & R & O
  J --> PG
  P -->|/metrics| A
```

部署细节（Dockerfile、Kustomize overlays、Helm chart、密钥、探针与优雅停机、安全基线）见
[`deploy/README.md`](deploy/README.md)。所有配置都只在本地校验（`deploy/validate.sh`），没有推送镜像或部署到任何云。

---

## 技术栈 / Tech stack

| 层 | 技术 |
|---|---|
| API | Go 1.26 · chi v5 · pgx v5 · goose v3 · go-redis v9 · coder/websocket · golang-jwt v5 · Prometheus client · slog |
| AI | CloudWeGo **Eino** + eino-ext Ollama ChatModel · tool calling · Ollama `qwen3:4b-instruct-8k`（`num_ctx 8192`） |
| 数据 | PostgreSQL 17 · Redis 7（docker compose 项目 `campusbite`，端口 54330 / 63790） |
| 学生端 | Expo SDK 58 · Expo Router · React Native 0.88 · react-native-web · Reanimated 4 · TanStack Query 5 · expo-image · expo-haptics |
| 商家端 | React 19 · Vite 8 · TypeScript · Tailwind CSS v4 · shadcn/ui · TanStack Query · React Router 7 · Recharts 3 · sonner |
| 部署 | 多阶段 Dockerfile（distroless / nginx-unprivileged）· docker compose · Kubernetes（Kustomize base + staging/production overlays）· Helm · GitHub Actions CI/CD |
| 质量 | `go test` / `go vet` · ESLint（Expo）· oxlint（商家端）· `tsc` · kubeconform · helm lint · actionlint |
| 图片 | 菜品 / 店铺 / 轮播图由本地 SDXL-Turbo sidecar（`tools/imagegen`）一次性生成，WebP ≤ 80 KB，随 API 静态托管 |

---

## API 概览 / API overview

完整定义：`services/api/api/openapi.yaml`（运行时 `GET /openapi.yaml`，文档页 `GET /docs`）。

| 分组 | 端点 |
|---|---|
| 认证 | `POST /api/v1/auth/login` · `GET /api/v1/auth/me` |
| 公共 | `GET /home` · `GET /shops` · `GET /shops/{id}` · `GET /shops/{id}/menu` · `GET /shops/{id}/reviews` · `GET /dishes/{id}` · `GET /search?q=` |
| 学生 | `GET /me` · `/me/coupons` · `/me/favorites`（`PUT`/`DELETE /me/favorites/{id}`）· `/me/wallet` · `POST /me/wallet/topup` |
| 购物车 | `GET /cart` · `POST /cart/items` · `PATCH`/`DELETE /cart/items/{lineId}` · `DELETE /cart` · `GET /checkout?merchant_id=` |
| 订单 | `POST /orders` · `GET /orders` · `GET /orders/{id}` · `POST /orders/{id}/cancel|confirm|reorder|review` · `GET /review-tags` |
| AI | `POST /ai/chat` → NDJSON 流：`tool` · `text` · `dishes` · `shops` · `cart` · `error` · `done` |
| 商家 | `GET`/`PATCH /merchant/store` · `GET /merchant/orders` · `POST /merchant/orders/{id}/{accept|start|ready|complete|reject}` · `GET /merchant/menu` · 菜品 / 分类 CRUD · `GET /merchant/images` · `GET /merchant/analytics` · `GET /merchant/reviews` · `POST /merchant/reviews/{id}/reply` · `GET /ops/status` |
| 实时 | `GET /api/v1/ws?token=` — `order.created/updated` · `queue.updated` · `menu.updated` · `shop.updated` · `cart.updated` · `wallet.updated` · `review.created/replied` · `demo.reset` |
| 运维 | `GET /healthz` · `GET /readyz` · `GET /metrics` · `POST /api/v1/admin/reset`（`X-Admin-Token`，仅演示模式） |

---

## 运行 / Getting started

前置：Docker、Go 1.26、Node 22+、本机 Ollama（`http://localhost:11434`）。

```bash
cd 03-campus-bite
./setup.sh          # 首次：创建 qwen3:4b-instruct-8k（../tools/ollama/setup.sh）· go mod download · npm ci
                    #       启动 Postgres/Redis · 迁移 · 灌入种子数据 · 检查菜品图片
./dev.sh            # 启动全部服务（后台运行，日志在 .logs/），等待健康后打印地址
./dev.sh status     # 查看端口与容器
./dev.sh reset      # 还原演示数据
./dev.sh stop       # 停止全部服务（docker compose down，保留数据卷）
```

| 服务 | 地址 | 账号 |
|---|---|---|
| 学生端（Expo Web） | http://localhost:4300 | 学号 `2023010001` / `campus123`（林小满） |
| 商家端 | http://localhost:4301 | `chuanxiang` · `mianshi` · `qingzhen` · `greenbowl` · `siplab` · `shenye` / `merchant123` |
| API | http://localhost:4302 | `/docs` · `/metrics` · `/healthz` · `/readyz` |

手机上运行学生端：`cd apps/mobile && npx expo start`，用 Expo Go 扫码（或 `npm run ios` / `npm run android`）；
真机访问时把 `EXPO_PUBLIC_API_URL` 指向电脑的局域网 IP，例如 `EXPO_PUBLIC_API_URL=http://192.168.1.20:4302 npx expo start`。

### 演示脚本 / Demo

```bash
./dev.sh
node demo/demo.mjs              # → ../videos/03-campus-bite.mp4（双屏：左学生端，右商家端）
DEMO_DRY=1 node demo/demo.mjs   # 只跑流程不录屏
```

脚本会先调用 reset 还原数据，然后依次演示：双端登录 → 首页实时排队与搜索 → 规格定制加购 → 结算与校园卡支付
→ 商家实时接单 / 出餐 / 核销 → 评价与商家回复 → 改价与售罄实时同步 → 调整出餐能力 → AI 帮我点 + 扫码支付
→ 再来一单 → 钱包充值 → 经营分析 → 云原生运维。

### 测试与检查 / Checks

```bash
(cd services/api && go vet ./... && go test ./...)
(cd apps/mobile && npx tsc --noEmit && npx expo lint)
(cd apps/merchant && npm run typecheck && npm run lint && npm run build)
deploy/validate.sh
```

---

## 目录结构 / Project structure

```
03-campus-bite/
├── services/api/                 Go API
│   ├── cmd/campusbite-api/       serve · migrate · seed / reset · healthcheck
│   ├── api/openapi.yaml          OpenAPI 3.1
│   ├── assets/images/            菜品 / 店铺 / 轮播 WebP（由 /assets 静态托管）
│   └── internal/
│       ├── ai/                   AI 帮我点：Eino ChatModel + 工具 + NDJSON 流
│       ├── auth/                 JWT 与 bcrypt
│       ├── cache/                Redis 读穿缓存
│       ├── config/               环境变量配置
│       ├── domain/               纯业务规则：订单状态机、等待时间、规格计价
│       ├── httpapi/              路由、中间件、处理器、WebSocket、探针
│       ├── metrics/              Prometheus 指标
│       ├── migrations/           goose SQL 迁移
│       ├── platform/             Postgres / Redis / 日志初始化
│       ├── ratelimit/            Redis 固定窗口限流
│       ├── realtime/             WebSocket Hub + Redis Pub/Sub 事件总线
│       ├── seed/                 确定性演示数据（catalog.json）
│       ├── service/              用例层：下单、购物车、菜单、评价、推荐
│       └── store/                pgx 数据访问层
├── apps/
│   ├── mobile/                   学生端 Expo app（src/app 路由 · src/components · src/lib）
│   └── merchant/                 商家端 React + Vite（src/pages · src/components · src/lib）
├── deploy/                       docker-compose · k8s（Kustomize）· helm · validate.sh · README
├── .github/workflows/            ci.yml · cd.yml（需放到仓库根目录的 .github/ 才会被 GitHub 执行）
├── scripts/gen-images.mjs        一次性生成菜品图片（tools/imagegen sidecar）
├── demo/demo.mjs                 演示录屏脚本
├── docs/screenshots/             截图（Playwright 生成）
├── setup.sh                      首次安装 + 种子数据
└── dev.sh                        一键启动 / 停止 / 重置
```

---

## 截图 / Screenshots

| 登录 | 首页 | 店铺 | 规格弹层 |
|---|---|---|---|
| ![](docs/screenshots/mobile-login.png) | ![](docs/screenshots/mobile-home.png) | ![](docs/screenshots/mobile-shop.png) | ![](docs/screenshots/mobile-sheet.png) |
| **结算** | **订单跟踪** | **AI 帮我点** | **我的** |
| ![](docs/screenshots/mobile-checkout.png) | ![](docs/screenshots/mobile-order.png) | ![](docs/screenshots/mobile-ai.png) | ![](docs/screenshots/mobile-me.png) |

| 实时订单看板 | 菜单管理 |
|---|---|
| ![](docs/screenshots/merchant-board.png) | ![](docs/screenshots/merchant-menu.png) |
| **门店设置** | **经营分析** |
| ![](docs/screenshots/merchant-store.png) | ![](docs/screenshots/merchant-analytics.png) |
| **评价管理** | **云原生运维** |
| ![](docs/screenshots/merchant-reviews.png) | ![](docs/screenshots/merchant-ops.png) |
