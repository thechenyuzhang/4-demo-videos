# 同频 Vibe · AI 原生兴趣社交平台

> **生成式 AI 内容创作 · 智能推荐 · 全栈开发**
>
> 选几个兴趣，AI 读出你的「兴趣 DNA」。一句灵感就能写成一篇带 AI 封面的笔记。推荐流会随你的每一次点赞实时变化，还能帮你找到同频的搭子，用 AI 破冰开聊。
> 所有 AI 能力都跑在本地（Ollama · Qwen3 + SDXL-Turbo），**零云端调用、零成本**。

![For You 推荐流](docs/screenshots/feed.png)

---

## ✨ 功能 Features

| | 功能 | 亮点 |
|---|---|---|
| 🧬 | **兴趣冷启动 Onboarding** | 动画兴趣标签云 → AI **流式生成**「兴趣 DNA」人设卡（昵称、称号、签名、话题），可一键生成专属 AI 头像 → 按向量相似度推荐兴趣圈和同频的人 |
| 🌊 | **For You 推荐流** | 瀑布流 + 混合推荐（Embedding 相似度 · 互动热度 · 时间衰减 · 社交关系 · MMR 多样性重排）。每张卡片都有「为什么推荐」标签。推荐 / 关注 / 热门三个 Tab，支持无限滚动。点赞或收藏后兴趣向量实时更新，出现「推荐已根据你的喜好更新」提示，卡片以弹簧动画重新排位 |
| ✍️ | **AI 创作工坊 Create Studio** | 一句灵感 → **流式结构化输出**（标题 / 正文 / 话题）。四种语气：小红书风 / 文艺 / 幽默 / 干货。支持 **AI 润色**、**AI 续写**。**AI 封面**提供胶片摄影 / 插画 / 3D / 水彩 / 赛博朋克五种风格，一次生成 3 张候选图供挑选。自动推荐要发布的圈子；发布后实时推送给兴趣相近的用户 |
| 💬 | **笔记详情** | 大图封面、点赞爱心粒子动画、收藏、楼中楼评论、**AI 评论区总结**（流式）、**AI 回复建议** chips |
| 🏕️ | **兴趣圈 Circles** | 加入 / 退出、圈内笔记、**实时讨论区**（SSE，显示在线人数）。每个圈有一位性格鲜明的 **AI 圈主**：@圈主 或以问号结尾提问，它会以自己的人设逐字流式回复，所有在线成员同步可见 |
| 💞 | **找搭子 Match** | 基于 Embedding 的匹配度 %、共同兴趣、**AI 破冰开场白**；点「打个招呼」直接打开私信，并预填好开场白 |
| 📨 | **实时私信 DM** | SSE 实时收发、「对方正在输入…」、未读角标；收到消息后自动生成 **AI 回复建议**。可以在另一个浏览器里登录第二个种子用户互聊 |
| 🔎 | **语义搜索** | 一句自然语言同时搜笔记、用户和圈子（向量检索 + 关键词加权），并配有 **AI 搜索总结**（RAG：只依据检索到的笔记作答，并注明出处作者） |
| 👤 | **个人主页 & 通知** | 兴趣雷达图、笔记 / 收藏 / 赞过三个网格、粉丝统计；通知铃铛**实时更新**，支持 toast 和跳转 |

---

## 🧠 推荐算法 How the recommender works

`src/lib/recommender.ts`

```
taste(u)   = normalize( 1.0·profile(u) + Σ 0.30·0.9^i · liked_i + Σ 0.45·0.9^i · saved_i )   // 最近 20 条，越新权重越大
relevance  = 0.56·simN + 0.14·engagement + 0.16·recency + 0.08·following + 0.06·circle − seen
  simN       = cosine(taste, post) 在候选池内做 min-max 归一化
  engagement = log1p(likes + 2·saves + 3·comments) / max
  recency    = exp(−age / 72h)
  seen       = 已赞过的笔记下沉：0.18 + 0.32·exp(−距点赞时间 / 1h)   // 刚赞过的沉得更深
MMR 重排    pick argmax  λ·relevance − (1−λ)·max cos(post, 已选)，λ = 0.72
            同时对客户端已展示的最后 6 条做 0.8 折扣去重，翻页时也能保持多样性
```

- **向量**：`qwen3-embedding:0.6b`（1024 维）。笔记、用户画像、圈子在写入时生成向量，以 Float32 BLOB 存进 SQLite。种子向量量化成 int8 缓存在 `src/db/seed/embeddings.json`，因此离线也能完成 seed。搜索查询使用 Qwen3 的 query instruction 前缀（非对称检索）。
- **兴趣向量实时更新**：每次点赞或收藏都会重新计算 `taste`。前端收到 `vibe:taste-updated` 后显示提示条，点「刷新」后重新排序，卡片以弹簧动画移动到新位置。
- **可解释性**：每张卡片都附带一个 `why` 标签。系统会从这几类原因里挑出主导的那个：和你赞过的笔记相似（cos > 0.45，约等于笔记两两相似度的 P95）、命中你的兴趣标签、来自你关注的人、来自你加入的圈子、刚刚发布、热度飙升、探索新兴趣。
- **热门**采用 Hacker News 式重力衰减：`(likes + 2·saves + 3·comments + 1) / (age_h + 2)^0.9`。**关注**按时间倒序排列。
- **发布即推送**：新笔记会和所有用户的 `taste` 计算 cos，≥ 0.45 的在线用户会实时收到「有一篇新笔记很适合你」。

---

## 🏗️ 架构 Architecture

```mermaid
flowchart LR
  subgraph Browser["浏览器 · React 19 Client Components"]
    UI["Feed / Create Studio / Circles / DM / Search<br/>Motion · shadcn/ui · Tailwind v4"]
    Hooks["AI SDK UI hooks<br/>useObject · useCompletion"]
    ES["EventSource (SSE)"]
  end

  subgraph Next["Next.js 16 · App Router (Node runtime, :4100)"]
    RSC["Server Components<br/>页面直出数据"]
    SA["Server Actions<br/>点赞 · 评论 · 关注 · 发布 · 私信"]
    RH["Route Handlers<br/>/api/ai/* · /api/feed · /api/search · /api/stream"]
    REC["Hybrid Recommender<br/>cosine + engagement + recency + MMR"]
    BUS["In-process Event Bus<br/>user:* · circle:* · global"]
    DB[("SQLite + Drizzle ORM<br/>data/vibe.db (WAL)")]
  end

  subgraph Local["本地 AI · $0"]
    OL["Ollama :11434<br/>qwen3:4b-instruct-8k · qwen3-embedding:0.6b"]
    IG["imagegen sidecar :4500<br/>SDXL-Turbo (MPS) · OpenAI Images API"]
  end

  UI -->|form actions| SA
  Hooks -->|stream| RH
  ES -->|text/event-stream| BUS
  RSC --> DB
  SA --> DB
  SA --> BUS
  RH --> REC --> DB
  RH -->|AI SDK streamText / Output.object / embed| OL
  RH -->|AI SDK generateImage| IG
  SA -->|embed on publish| OL
```

**数据流示例：在圈子里 @AI 圈主**

1. `sendCircleMessage` Server Action 写库，并发布 `circle-message` 事件。所有在线成员通过 SSE 即时看到这条消息。
2. 命中 `@圈主` 或以问号结尾时，`after()` 会在响应返回之后启动 `runCircleHost`。它用 `streamText` 带上圈主人设和最近的聊天上下文，并以每 60 ms 一次的节流把 `circle-bot` delta 广播给整个房间。
3. 流式结束后，回复写入 `circle_messages`（`authorId = null` 表示 AI）。

---

## 🧰 技术栈 Tech stack

| 层 | 技术 | 说明 |
|---|---|---|
| 框架 | **Next.js 16.5** (App Router, Turbopack) · **React 19.3** | Server Components、Server Actions、Route Handlers、`after()`、async `params` |
| 语言 | **TypeScript 5.9** (strict) · **Zod 4** | 所有 AI 结构化输出、API 入参都用 Zod 校验 |
| UI | **Tailwind CSS 4.3** · **shadcn/ui** (Radix) · **Motion 15** · lucide · sonner | 糖果渐变主题、玻璃导航、弹簧微交互、骨架屏 |
| 字体 | Outfit · Plus Jakarta Sans · PingFang SC | 由 Fontsource 自托管 |
| AI | **Vercel AI SDK 7** (`ai`, `@ai-sdk/react`, `@ai-sdk/openai-compatible`) | `streamText` + `Output.object`（流式结构化输出）、`embed/embedMany`、`generateImage` |
| 模型 | **Ollama** · `qwen3:4b-instruct-8k` · `qwen3-embedding:0.6b` | 本地推理，OpenAI 兼容接口（`-8k` = 8K 上下文，见 `tools/ollama`） |
| 生图 | 本地 SDXL-Turbo sidecar（`tools/imagegen`，OpenAI Images API 形状） | 中文提示词先由 LLM 翻译成英文，再叠加风格预设 |
| 数据 | **SQLite** (better-sqlite3, WAL) · **Drizzle ORM 0.45** · drizzle-kit 迁移 | 向量以 Float32 BLOB 存储，余弦相似度在 Node 内计算 |
| 实时 | **Server-Sent Events** + 进程内事件总线 | 私信、正在输入、通知、圈子讨论、AI 圈主流式回复、在线人数 |
| 鉴权 | HMAC 签名 Cookie（演示用） | 登录页一键选择种子用户，或创建新用户 |
| 测试/录屏 | **Playwright** (headless) · `tools/demo-recorder` | 端到端脚本 + 自动化 demo 视频 |

---

## 🚀 运行 How to run

**前置条件**：Node 20+（实测 22.13）、本地 [Ollama](https://ollama.com)，并已拉取模型：

```bash
../tools/ollama/setup.sh   # pull qwen3:4b-instruct + qwen3-embedding:0.6b，创建 8K 上下文的 qwen3:4b-instruct-8k
```

AI 封面和头像需要共享的生图 sidecar `../tools/imagegen`（`dev.sh` 会自动启动它；首次运行会下载 SDXL-Turbo 权重）。

```bash
./setup.sh          # 首次：npm install + 建库 + 灌种子数据（16 用户 · 10 圈子 · 64 篇笔记 · 评论/点赞/关注/私信）
./dev.sh            # 生产模式：按需 next build → next start :4100，预热模型，等健康检查通过后打印地址
./dev.sh dev        # 开发模式（热更新）
./dev.sh status     # 健康状态（DB / Ollama / imagegen）
./dev.sh stop       # 停止（Ollama 和共享的 imagegen sidecar 保持运行）
```

打开 <http://localhost:4100>，在登录页选择一位种子用户（例如 **山野阿杰**），或创建新用户体验冷启动流程。

| 操作 | 命令 |
|---|---|
| 重置为种子状态 | `curl -X POST http://localhost:4100/api/admin/reset`（仅限 localhost），或 `npm run db:seed` |
| 重新生成种子图片 | `npm run seed:images`（已生成并提交在 `public/seed/`，通常无需运行） |
| 类型检查 / Lint / 构建 | `npm run typecheck` · `npm run lint` · `npm run build` |
| 录制 demo 视频 | `node demo/demo.mjs`（需先 `./dev.sh`）→ `../videos/01-vibe-social.mp4`；`DEMO_DRY=1` 只跑脚本，不录制 |

**体验实时私信**：再开一个无痕窗口，以另一位用户登录（例如 **林小鹿**）。两边互发消息，可以看到「正在输入…」、实时到达和 AI 回复建议。

### 环境变量（均有默认值）

| 变量 | 默认值 |
|---|---|
| `OLLAMA_BASE_URL` | `http://localhost:11434` |
| `CHAT_MODEL` / `EMBED_MODEL` | `qwen3:4b-instruct-8k` / `qwen3-embedding:0.6b` |
| `IMAGE_API_BASE_URL` / `IMAGE_MODEL` | `http://localhost:4500/v1` / `sdxl-turbo` |
| `DATABASE_PATH` / `UPLOAD_DIR` | `data/vibe.db` / `data/uploads` |
| `SESSION_SECRET` | `vibe-local-demo-secret` |

Ollama 或 sidecar 不可用时，相关按钮会弹出清晰的中文错误提示（HTTP 503），其余功能照常可用。

---

## 📁 项目结构 Project structure

```
01-vibe-social/
├── src/
│   ├── app/
│   │   ├── (app)/                 # 登录后的主界面（左导航 | 内容 | 右侧栏；移动端底部 Tab）
│   │   │   ├── page.tsx           #   For You / 关注 / 热门
│   │   │   ├── create/            #   AI 创作工坊
│   │   │   ├── post/[id]/         #   笔记详情 + 相似推荐
│   │   │   ├── circles/[slug]/    #   兴趣圈 + 实时讨论 + AI 圈主
│   │   │   ├── match/             #   找搭子
│   │   │   ├── messages/[id]/     #   实时私信
│   │   │   ├── search/            #   语义搜索
│   │   │   └── u/[handle]/        #   个人主页
│   │   ├── login/ · onboarding/   # 登录 / 冷启动
│   │   ├── api/
│   │   │   ├── ai/*               # persona · compose · rewrite · cover · avatar · comment-summary
│   │   │   │                      # reply-suggestions · icebreaker · dm-suggestions · search-summary
│   │   │   ├── feed · search      # 推荐分页 / 语义搜索
│   │   │   ├── stream             # SSE
│   │   │   └── admin/reset        # 重置种子数据
│   │   ├── media/[file]           # 运行时生成的图片（data/uploads）
│   │   └── actions.ts             # 所有 Server Actions
│   ├── components/                # feed · post · create · circles · match · messages · search · profile · shell · ui
│   ├── db/                        # Drizzle schema · 连接 · seed（用户/圈子/笔记/聊天 + 向量缓存）
│   └── lib/
│       ├── ai/                    # provider · embed · images · schemas · circle-host
│       ├── recommender.ts         # 混合推荐 + MMR + 可解释性
│       ├── search.ts · queries.ts # 语义检索 / 读模型
│       ├── realtime.ts            # 事件总线 + 在线状态
│       └── session.ts · vectors.ts · interests.ts
├── drizzle/                       # SQL 迁移
├── public/seed/                   # 种子图片（AI 生成的 WebP：头像 / 圈子 / 笔记封面）
├── scripts/                       # seed.mts · gen-seed-images.mts
├── demo/demo.mjs                  # 自动化演示脚本（tools/demo-recorder）
├── docs/screenshots/              # README 截图（Playwright 生成）
├── setup.sh · dev.sh
└── data/                          # 运行时：vibe.db + uploads（git 忽略）
```

---

## 📸 截图 Screenshots

| 登录 | 兴趣冷启动 · 兴趣 DNA |
|---|---|
| ![](docs/screenshots/login.png) | ![](docs/screenshots/onboarding.png) |
| **AI 创作工坊** | **笔记详情 · AI 评论总结 / 回复建议** |
| ![](docs/screenshots/create.png) | ![](docs/screenshots/post.png) |
| **兴趣圈 · AI 圈主流式回复** | **找搭子 · AI 破冰** |
| ![](docs/screenshots/circle.png) | ![](docs/screenshots/match.png) |
| **实时私信 · AI 回复建议** | **语义搜索 · AI 总结** |
| ![](docs/screenshots/messages.png) | ![](docs/screenshots/search.png) |
| **个人主页 · 兴趣雷达** | **移动端** |
| ![](docs/screenshots/profile.png) | ![](docs/screenshots/mobile.png) |

---

## 📝 说明 Notes

- 种子数据（用户、笔记、评论、圈主人设、私信）均为虚构的中文内容，由固定随机种子（mulberry32）生成，每次重置结果完全一致。笔记的点赞数由「社区基线 + 真实点赞记录」组成，看起来更像一个活跃的社区。
- 实时层使用进程内事件总线，适合单实例部署。如果要横向扩展，可以把 `src/lib/realtime.ts` 换成 Redis Pub/Sub。
- Ollama 的 JSON-Schema 约束解码会把字段按字母序输出（`body` 排在 `title` 前），所以结构化输出使用 JSON mode，在指令里规定字段顺序，再用 Zod 校验。这样流式渲染时标题总是先出现。
