# 求索 Lumen · AI 科研助手智能体

> 大模型应用 · RAG 检索增强 · 工具调用能力实践

**求索 Lumen** 是一个完全运行在本地的 AI 科研助手。它把 arXiv 论文变成可检索、可引用的私人文献库，用 **Spring AI** 实现了一个真正会“查资料”的 ReAct 智能体：先思考、再调用工具（检索文献库、搜索 arXiv、导入论文、对比方法、写笔记、生成 BibTeX），最后给出**每个论断都能点回 PDF 原文**的回答。

所有推理都在本机的 **Ollama**（`qwen3:4b-instruct-8k` + `qwen3-embedding:0.6b`）上完成，成本为 $0，数据不出本机。

![首页](docs/screenshots/01-home.png)

---

## 功能一览

| | 功能 | 亮点 |
|---|---|---|
| Ⅰ | **文献库 Library** | arXiv 实时检索（遵守 1 次/3 秒限速）、按编号/链接导入、PDF 拖拽上传；导入流水线 **下载 → 解析 → 切块 → 向量化 → 入库** 实时可视化；大模型自动生成简称、一句话 TL;DR、标签与关键概念 |
| Ⅱ | **研究助理 Agent** | 自研 ReAct 循环 + 7 个 Spring AI `@Tool`；SSE 流式输出 `thinking / tool_call / tool_result / token / citation / done`；“研究日志”时间线可展开每一步的参数、耗时与工具原始输出；回答中的 `[n]` 悬停看原文、点击在 PDF 中定位并高亮；对话与记忆持久化 |
| Ⅲ | **论文阅读器 Reader** | pdf.js 渲染 + 文本层；AI 面板：结构化摘要（TL;DR / 贡献 / 方法 / 实验 / 局限）、划词“解释选中内容”、仅限本文的 RAG 问答（引用可回跳页码并高亮） |
| Ⅳ | **综述生成 Review** | 选择论文与主题 → 逐篇检索证据 → 流式撰写带引用的 Related Work（含对比表格）；一键导出 Markdown / BibTeX、存为笔记 |
| Ⅴ | **知识图谱 Graph** | 论文节点 + 大模型抽取的概念节点；共享概念边 + 向量余弦相似边；d3-force 布局，支持缩放、拖拽、点击查看详情并跳转提问 |
| Ⅵ | **研究笔记 Notebook** | Markdown + KaTeX 笔记，编辑 / 分栏 / 预览三种模式；关联论文；研究助理通过 `save_note` 工具写入的笔记会标注来源对话 |
| Ⅶ | **首页 Dashboard** | 文献统计、年代分布、研究动态时间线、快速提问与快捷入口 |

### 智能体可调用的工具

| 工具 | 作用 |
|---|---|
| `search_library` | 向量检索本地文献库（可按论文过滤），返回带编号、可引用的原文片段 |
| `search_arxiv` | 调用 arXiv API 检索论文（全局 3 秒限速 + 缓存） |
| `import_paper` | 下载 PDF 并走完整导入流水线，进度实时回传到研究日志 |
| `get_paper_details` | 读取论文元数据、摘要、TL;DR 与关键概念 |
| `compare_papers` | 按指定维度对多篇论文并列检索证据 |
| `save_note` | 把结论写入研究笔记并关联论文 |
| `generate_bibtex` | 生成 BibTeX 引用条目 |

---

## 架构

```mermaid
flowchart LR
  subgraph Browser["浏览器 · Vue 3 + Vite (:4200)"]
    UI["Pinia 状态 · Vue Router<br/>pdf.js · d3-force · markdown-it + KaTeX"]
  end

  subgraph API["Spring Boot 4 + Spring AI 2 (:4201)"]
    direction TB
    Agent["AgentService<br/>自研 ReAct 循环"]
    Tools["ResearchTools<br/>7 × @Tool"]
    Reader["Reader / Review<br/>流式生成"]
    Import["ImportService<br/>下载→解析→切块→向量化→入库"]
    Store["ChunkStore<br/>VectorStore 实现 · JSON 持久化"]
    Session["Spring AI Session<br/>对话记忆 (JDBC)"]
    DB[("H2 文件数据库<br/>论文 · 概念 · 笔记 · 对话 · 综述")]
  end

  Ollama["Ollama (本地)<br/>qwen3:4b-instruct-8k<br/>qwen3-embedding:0.6b"]
  Arxiv["arXiv API<br/>export.arxiv.org"]

  UI -- "REST + SSE (/api 代理)" --> API
  Agent -- "ChatClient + tool schemas" --> Ollama
  Agent -- "ToolCallback.call()" --> Tools
  Tools --> Store
  Tools --> Import
  Tools --> Arxiv
  Import --> Arxiv
  Import -- "PDFBox" --> Store
  Store -- "embeddings" --> Ollama
  Reader --> Store
  Reader --> Ollama
  Agent --> Session
  API --> DB
```

**一次智能体对话的流程**：`ChatClient` 携带 7 个工具的 JSON Schema 调用 Ollama（关闭 Spring AI 的自动工具执行）→ 模型返回 tool calls → `AgentService` 自己执行 `ToolCallback.call()`，计时并把 `tool_call` / `tool_progress` / `tool_result` 通过 SSE 推给前端 → 工具结果作为 `ToolResponseMessage` 回填 → 循环直到模型给出最终回答（最多 6 步，最后一步禁用工具）。`search_library` 检索到的每个片段都会登记为全局编号的 `citation` 事件，因此前端能把回答里的 `[n]` 精确映射回论文、页码与原文。

**面向 4B 小模型的护栏**：模型未输出 “Thought:” 时，根据工具与参数自动生成可读的思考说明；用户明确要求的动作（保存笔记、arXiv 检索、导入、BibTeX）若被模型跳过，会追加一次系统提示让它补上；同一工具同参数的重复调用直接命中缓存；最后一步禁用工具，保证一定给出回答；模型把 tool call 以文本形式输出时也会被解析修复。

---

## 技术栈

| 层 | 技术 |
|---|---|
| 后端 | Java 17 · **Spring Boot 4.2** · **Spring AI 2.1**（Ollama ChatClient / EmbeddingModel、`@Tool`、Session 记忆、`AbstractObservationVectorStore`、TokenTextSplitter） |
| 文档处理 | Apache PDFBox 3（逐页抽取，保留页码元数据）· Spring AI PDF Reader（兜底） |
| 存储 | H2 文件数据库（JdbcClient）· 自研向量存储（余弦检索 + 过滤表达式，原子写盘） |
| 模型 | Ollama 本地：`qwen3:4b-instruct-8k`（即 `qwen3:4b-instruct` + `num_ctx 8192`；对话 / 工具调用 / JSON Schema 结构化输出）、`qwen3-embedding:0.6b`（1024 维向量） |
| 前端 | Vue 3.5 · Vite 8 · TypeScript 6 · Pinia · Vue Router · Tailwind CSS 4 |
| 渲染 | pdf.js 6（Canvas + TextLayer 高亮）· markdown-it + KaTeX（自定义公式与引用插件）· d3-force / d3-zoom |
| 字体 | Newsreader · Noto Serif SC · Inter · Noto Sans SC · JetBrains Mono（fontsource 本地加载） |

---

## 快速开始

**前置条件**：Node.js ≥ 22、Java 17、[Ollama](https://ollama.com) 已运行。`setup.sh` 会调用仓库共享脚本 `../tools/ollama/setup.sh`（幂等）准备模型，也可以手动执行：

```bash
ollama pull qwen3:4b-instruct
ollama pull qwen3-embedding:0.6b
ollama create qwen3:4b-instruct-8k -f ../tools/ollama/Modelfile.qwen3-4b-instruct-8k   # 同一权重，固定 num_ctx 8192
```

> 为什么用 `-8k` 标签：新版 Ollama 会按空闲显存自动放大默认上下文（64 GB Mac 上为 256K，4B 模型会占用约 42 GB）。四个演示应用共用这个固定 8K 上下文的标签，只需加载一个模型实例；后端仍显式传 `num_ctx: 8192`。

```bash
./setup.sh        # 首次：npm install + Maven 编译 + 种子数据（8 篇论文 / 6 篇笔记 / 1 段示例对话，约 3-6 分钟）
./dev.sh          # 启动后端 :4201 与前端 :4200，等待健康检查并预热模型
open http://localhost:4200

./dev.sh status   # 查看状态
./dev.sh reset    # 恢复到种子快照（演示前使用，结果可复现）
./dev.sh stop     # 停止全部服务
```

可选环境变量：`OLLAMA_BASE_URL`（默认 `http://localhost:11434`）、`LUMEN_CHAT_MODEL`（默认 `qwen3:4b-instruct-8k`）、`LUMEN_EMBED_MODEL`（默认 `qwen3-embedding:0.6b`）、`LUMEN_DATA_DIR`。

Ollama 未运行时，界面依旧可浏览（文献、笔记、PDF、图谱），AI 功能会给出明确的中文提示而不是报错。

**本机耗时参考**（Apple Silicon，qwen3:4b-instruct-8k，Ollama 同时服务其他任务时会更慢）：

| 操作 | 耗时 |
|---|---|
| `setup.sh` 种子 8 篇论文（含下载、向量化、概念抽取、示例对话） | 约 2.5–6 分钟 |
| 导入一篇 arXiv 论文（14–43 页） | 10–50 s |
| 智能体一轮问答（1–2 次工具调用） | 10–30 s |
| 结构化摘要 / 解释选段 / 单篇问答 | ~25 s / ~5 s / ~10 s |
| 4 篇论文的综述 | ~30 s |

**种子论文**：Attention Is All You Need · RAG · ReAct · Chain-of-Thought · LoRA · DDPM · ViT · Toolformer。

**录制演示视频**：先 `./dev.sh`，再 `node demo/demo.mjs`（依赖 `tools/demo-recorder`；脚本开头会自动 reset 到种子快照，全程约 5–6 分钟真实时间，成片约 2:45，输出到仓库根目录 `videos/02-lumen-research.mp4`）。

---

## 截图

| | |
|---|---|
| ![文献库](docs/screenshots/02-library.png) | ![导入流水线](docs/screenshots/03-import.png) |
| ![研究助理](docs/screenshots/04-agent.png) | ![引用定位](docs/screenshots/05-citation.png) |
| ![论文阅读器](docs/screenshots/06-reader.png) | ![综述生成](docs/screenshots/07-review.png) |
| ![知识图谱](docs/screenshots/08-graph.png) | ![研究笔记](docs/screenshots/09-notes.png) |

---

## 项目结构

```
02-lumen-research/
├── setup.sh / dev.sh              # 一键安装 · 启停 / 重置
├── backend/                       # Spring Boot 4 + Spring AI 2（Java 17, Maven Wrapper）
│   └── src/main/java/dev/lumen/
│       ├── agent/                 # ReAct 循环、7 个 @Tool、引用登记、对话持久化
│       ├── library/               # arXiv 客户端、PDF 解析、导入流水线、概念抽取、BibTeX
│       ├── rag/                   # ChunkStore（VectorStore 实现）、Retriever
│       ├── reader/                # 结构化摘要 / 解释选段 / 单篇问答
│       ├── review/                # 综述生成
│       ├── graph/                 # 知识图谱（概念边 + 相似边）
│       ├── notes/  dashboard/     # 笔记、首页统计与动态
│       ├── admin/                 # 种子数据、快照与重置
│       └── ai/ common/ config/    # LLM 封装、SSE、Ollama 状态、配置
├── web/                           # Vue 3 + Vite + TS + Tailwind 4
│   └── src/
│       ├── views/                 # Home · Library · Agent · Reader · Review · Graph · Notes
│       ├── components/            # AgentTrace、PdfViewer、GraphCanvas、MarkdownView…
│       ├── stores/                # Pinia：chat、library、notes、health、toast
│       └── lib/                   # api、sse、markdown(+KaTeX/引用)、pdf、highlight
├── demo/demo.mjs                  # Playwright 演示脚本
├── docs/screenshots/              # 截图
└── data/                          # 运行时数据（git 忽略）：H2、向量、PDF、快照
```
