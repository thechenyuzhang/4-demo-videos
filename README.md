# 4 个 AI 全栈项目 · Demo Showcase

四个可以完整运行的项目 demo，每个都附一段 1080p 演示视频，带**中文讲解配音**（老师式路演：技术栈、功能、实现原理、用户价值）和原创**背景音乐**。四个项目的**后端分别用四种语言**（TypeScript · Java · Go · Python）写成，UI 风格也各不相同。所有 AI 能力都跑在本机：Ollama 上的 Qwen3 负责对话、工具调用和向量，SDXL-Turbo 负责生图，视频配音用 Qwen3-TTS，配乐用 ACE-Step 1.5。不调用任何云端或付费 API，**运行成本 $0**。

| # | 项目 | 主题 | 后端 | 前端 | AI | 视频 |
|---|---|---|---|---|---|---|
| 01 | [**同频 Vibe**](01-vibe-social/) | AI 原生兴趣社交平台 | **TypeScript** · Next.js 16 (App Router, Server Actions) · Drizzle + SQLite · SSE | React 19 · Tailwind 4 · shadcn/ui · Motion | Vercel AI SDK 7 · 混合推荐 + MMR · SDXL-Turbo 封面 | [▶ 观看](videos/01-vibe-social.mp4) |
| 02 | [**求索 Lumen**](02-lumen-research/) | AI 科研助手智能体 | **Java 17** · Spring Boot 4 · Spring AI 2 · H2 · PDFBox | Vue 3 · Vite · Pinia · pdf.js · d3-force · KaTeX | ReAct 智能体 + 7 个 `@Tool` · RAG 可溯源引用 · arXiv | [▶ 观看](videos/02-lumen-research.mp4) |
| 03 | [**食刻 CampusBite**](03-campus-bite/) | 云原生校园点餐平台 | **Go 1.26** · chi · pgx/PostgreSQL 17 · Redis 7 · WebSocket | Expo SDK 58 (iOS / Android / Web) · React 19 商家端 | CloudWeGo Eino 工具调用「AI 帮我点」 · Docker / K8s / Helm / GitHub Actions | [▶ 观看](videos/03-campus-bite.mp4) |
| 04 | [**智影 MedVision**](04-medvision/) | AI 医学影像分析智能体 | **Python 3.12** · FastAPI · PyTorch (MPS) · timm · SQLite | SvelteKit (Svelte 5) · Tailwind 4 · d3 · Canvas | 4 个微调 CNN · Grad-CAM · UMAP · Pydantic AI 视觉智能体 | [▶ 观看](videos/04-medvision.mp4) |

---

## 01 · 同频 Vibe — AI 原生兴趣社交平台

> 生成式 AI 内容创作 · 智能推荐 · 全栈开发

[![同频 Vibe 演示视频](videos/posters/01-vibe-social.jpg)](videos/01-vibe-social.mp4)

**▶ [演示视频 `videos/01-vibe-social.mp4`](videos/01-vibe-social.mp4)（3:46）** · 详细文档：[`01-vibe-social/README.md`](01-vibe-social/README.md)

**技术栈**：Next.js 16 · React 19 · TypeScript · Vercel AI SDK 7 · Drizzle + SQLite · SSE · Tailwind 4 · shadcn/ui · Motion

- 选几个兴趣，AI **流式生成「兴趣 DNA」人设卡**，再按向量相似度推荐兴趣圈和同频的人
- **For You 推荐流**：Embedding 相似度 + 热度 + 时间衰减 + 社交关系，最后用 MMR 做多样性重排；每次点赞都会实时更新兴趣向量并重新排序，每张卡片注明「为什么推荐」
- **AI 创作工坊**：一句灵感生成结构化笔记（四种语气），支持 AI 润色和续写；本地 SDXL-Turbo 生成五种风格的封面，每次 3 张候选
- AI 评论区总结与回复建议 · 每个兴趣圈有一位会流式回复的 **AI 圈主** · 找搭子时 AI 写破冰开场白 · 实时私信（正在输入、未读角标）
- **语义搜索 + RAG 总结**，实时通知与兴趣雷达

**视频章节**：`0:21` 登录 · 新用户注册 · `0:29` 兴趣冷启动 · `0:45` For You 推荐流 · `1:08` AI 创作工坊 · `2:05` 笔记详情 · AI 评论助手 · `2:21` 兴趣圈 · AI 圈主 · `2:36` 找搭子 · 实时私信 · `2:59` 语义搜索 · `3:16` 实时通知 · 个人主页

---

## 02 · 求索 Lumen — AI 科研助手智能体（Research Agent）

> 大模型应用 · RAG 检索增强 · 工具调用能力实践

[![求索 Lumen 演示视频](videos/posters/02-lumen-research.jpg)](videos/02-lumen-research.mp4)

**▶ [演示视频 `videos/02-lumen-research.mp4`](videos/02-lumen-research.mp4)（3:11）** · 详细文档：[`02-lumen-research/README.md`](02-lumen-research/README.md)

**技术栈**：Java 17 · Spring Boot 4 · Spring AI 2 · H2 · PDFBox · Vue 3 · Vite · Pinia · Tailwind 4 · pdf.js · d3-force · KaTeX

- **ReAct 研究智能体**：自研循环 + 7 个 Spring AI `@Tool`（检索文献库、搜索 arXiv、导入论文、读取详情、对比论文、写笔记、生成 BibTeX）；SSE 实时推送思考、工具调用和工具结果，生成可展开的研究日志
- **可溯源 RAG**：回答里的每个 `[n]` 都对应 PDF 原文片段，悬停可预览，点击会在阅读器中定位并高亮
- arXiv 实时检索与一键导入，可视化 **下载 → 解析 → 切块 → 向量化** 流水线
- **论文阅读器**：AI 结构化摘要、划词解释、只检索本篇的问答
- **综述生成**：按论文逐篇检索证据，流式写出带引用的 Related Work，可导出 Markdown 和 BibTeX；另有 **知识图谱**（共享概念边 + 向量相似边）和 Markdown + KaTeX **研究笔记**

**视频章节**：`0:21` 研究台首页 · `0:26` 文献库 · `0:54` 研究助理 Agent · `1:20` 论文阅读器 · `1:54` 文献综述 · `2:13` 知识图谱 · `2:33` 研究笔记

---

## 03 · 食刻 CampusBite — 云原生校园点餐平台

> Web 与移动端全栈开发 · 云端部署上线

[![食刻 CampusBite 演示视频](videos/posters/03-campus-bite.jpg)](videos/03-campus-bite.mp4)

**▶ [演示视频 `videos/03-campus-bite.mp4`](videos/03-campus-bite.mp4)（4:33）** · 详细文档：[`03-campus-bite/README.md`](03-campus-bite/README.md)

**技术栈**：Go 1.26 · chi · pgx · PostgreSQL 17 · Redis 7 · WebSocket · CloudWeGo Eino · Expo SDK 58（iOS / Android / Web）· React 19 · Vite 8 · Docker · Kubernetes · Helm · GitHub Actions

- **学生端 Expo App**（同一套代码运行在 iOS / Android / Web）：WebSocket 实时推送排队人数和预计等待、规格弹层、乐观更新购物车、自动选择最优优惠券、预约取餐时段、校园卡 / 扫码支付、订单实时跟踪和取餐码
- **商家端实时看板**：新单提醒，接单 → 制作 → 出餐 → 核销；改价、售罄、调整出餐能力都会实时同步到所有学生端，排队时间自动重新估算
- **「AI 帮我点」**：Eino + Ollama 工具调用（`recommend` · `search_menu` · `estimate_wait` · `add_to_cart`），一句大白话就能完成推荐、选规格、加购和结算
- 评价与商家回复、钱包充值、收藏、经营分析图表
- **云原生交付**：distroless 多阶段镜像、docker compose、Kustomize（staging / production）、Helm Chart、GitHub Actions CI/CD；Prometheus `/metrics`、`/healthz` `/readyz`、优雅停机、Redis Pub/Sub 支撑多副本扩展

**视频章节**：`0:23` 双端登录 · `0:35` 首页 · 实时排队 · `0:58` 点单 · 规格定制 · `1:18` 结算 · 校园卡支付 · `1:34` 商家实时接单 · `1:53` 评价 · 商家回复 · `2:15` 改价 · 售罄 实时同步 · `2:29` 出餐能力 · 排队预估 · `2:45` AI 点餐助手 · `3:18` 订单 · 再来一单 · `3:34` 我的 · 校园卡钱包 · `3:50` 经营分析 · `3:58` 云原生 · 部署上线

---

## 04 · 智影 MedVision — AI 医学影像分析智能体（Vision Agent）

> PyTorch 深度学习 · 图像特征提取 · 视觉模型实践

[![智影 MedVision 演示视频](videos/posters/04-medvision.jpg)](videos/04-medvision.mp4)

**▶ [演示视频 `videos/04-medvision.mp4`](videos/04-medvision.mp4)（4:03）** · 详细文档：[`04-medvision/README.md`](04-medvision/README.md)

**技术栈**：Python 3.12 · PyTorch (Apple MPS) · timm · Grad-CAM · umap-learn · scikit-learn · FastAPI · Pydantic AI · SQLite · SvelteKit (Svelte 5) · Tailwind 4 · d3 · Canvas

- 在 Apple MPS 上微调 **4 个专科 CNN**：胸片肺炎 95.8%、脑 MRI 4 分类 94.9%、皮肤镜 7 分类 87.1%、血细胞 8 分类 99.1%（均为测试集 Acc），另有模态路由器自动选择模型；权重随仓库提供
- **Canvas 阅片工作站**：缩放、平移、窗宽窗位、反相、测距、直方图，四角叠加 DICOM 风格信息
- **可解释性**：Grad-CAM 热力图（可调透明度、色图、目标层），显著区域的文字描述，多层特征图
- **特征空间**：UMAP 嵌入散点图 + Top-K 余弦相似病例检索与近邻投票
- **Vision Agent**：Pydantic AI 驱动 7 个类型化影像工具，输出结构化报告；配有报告中心（编辑、签发、导出 Markdown 和 PDF）、模型实验室（训练曲线、混淆矩阵、ROC）和 SSE 实时进度的批量分析

**视频章节**：`0:19` 影像工作站 · `0:53` AI 分析 · `1:26` 特征空间 · `1:53` Vision Agent · `2:22` 报告中心 · `2:47` 模型实验室 · `3:13` 批量分析


---

## 共享基础设施

| 目录 | 作用 |
|---|---|
| [`tools/ollama/`](tools/ollama/) | 本地大模型：`qwen3:4b-instruct-8k`（对话 / 工具调用 / 结构化输出）+ `qwen3-embedding:0.6b`（1024 维向量）。`setup.sh` 会拉取模型，并创建 8K 上下文的 tag。新版 Ollama 在 64 GB 机器上默认使用 256K 上下文，4B 模型会因此占用约 42 GB 内存 |
| [`tools/imagegen/`](tools/imagegen/) | OpenAI Images API 兼容的本地生图服务（SDXL-Turbo · diffusers · Apple MPS，`:4500`），给 Vibe 生成封面和头像，给 CampusBite 生成菜品图 |
| [`tools/demo-recorder/`](tools/demo-recorder/) | 演示视频录制器：Playwright + CDP screencast → 1920×1080 H.264。带动画光标、点击涟漪、字幕、章节卡、高亮框和片头片尾；另有「手机 + 浏览器」双屏舞台模式，用来演示实时联动 |
| [`tools/voiceover/`](tools/voiceover/) | 视频配音：OCR 还原字幕时间轴 → 每个项目的讲解稿 `<project>/demo/voiceover.json` → Qwen3-TTS（MLX，本地）合成统一的老师音色 → Whisper 回听校验 → 按需定格画面或加速等待，让讲解与画面严格同步；背景音乐随人声自动闪避，响度统一到 -16 LUFS |
| [`tools/music/`](tools/music/) | 四首原创纯音乐配乐，ACE-Step 1.5（MIT，可商用）在本机生成，每个项目一种风格 |
| [`docs/CONVENTIONS.md`](docs/CONVENTIONS.md) | 四个项目共同遵守的约定：端口、本地 AI、质量标准、demo 脚本契约 |

## 本地运行

**前置条件**：macOS（Apple Silicon）、[Ollama](https://ollama.com)、Node 22+、Docker（CampusBite 需要）、JDK 17+（Lumen 需要）、Go 1.26（CampusBite 需要）、[uv](https://docs.astral.sh/uv/)（MedVision 和生图服务需要）。

```bash
tools/ollama/setup.sh                 # 拉取 Qwen3 模型并创建 8K 上下文 tag（一次）
tools/imagegen/run.sh                 # 启动本地生图服务（首次运行会下载约 7 GB 的 SDXL-Turbo 权重）

cd 01-vibe-social && ./setup.sh && ./dev.sh      # → http://localhost:4100
cd 02-lumen-research && ./setup.sh && ./dev.sh   # → http://localhost:4200
cd 03-campus-bite && ./setup.sh && ./dev.sh      # → 学生端 http://localhost:4300 · 商家端 http://localhost:4301
cd 04-medvision && ./setup.sh && ./dev.sh        # → http://localhost:4400
```

每个项目都有 `./dev.sh stop` / `status` / `reset`（恢复确定性的种子数据），以及 `demo/demo.mjs`（启动后运行 `node <project>/demo/demo.mjs`，即可重新录制 `videos/<project>.mp4`）。录好的无声视频再用 `tools/voiceover/render.py <project>/demo/voiceover.json` 配上讲解和音乐（重新录制后，讲解稿里的时间锚点要按新视频调整）。

| 端口 | 服务 |
|---|---|
| 4100 | Vibe（Next.js） |
| 4200 / 4201 | Lumen 前端 / Spring Boot API |
| 4300 / 4301 / 4302 | CampusBite 学生端（Expo Web）/ 商家端 / Go API · Postgres 54330 · Redis 63790 |
| 4400 / 4401 | MedVision 前端 / FastAPI |
| 4500 | 本地生图服务 |
| 11434 | Ollama |

## 仓库结构

```
01-vibe-social/      同频 Vibe        TypeScript · Next.js
02-lumen-research/   求索 Lumen       Java · Spring Boot + Vue
03-campus-bite/      食刻 CampusBite  Go · Expo + React（含 Docker / K8s / Helm / CI 配置）
04-medvision/        智影 MedVision   Python · FastAPI + SvelteKit（含已训练的模型权重）
tools/               共享工具：ollama · imagegen · demo-recorder · voiceover · music
videos/              四段配音演示视频（.mp4）+ 章节时间轴（.chapters.txt）+ 封面图
docs/                约定文档
```

> CampusBite 的 GitHub Actions 工作流放在 `03-campus-bite/.github/workflows/`，作为部署配置示例，不在本仓库根目录启用。
>
> 智影 MedVision 仅供科研教学演示，不能用于临床诊断。
