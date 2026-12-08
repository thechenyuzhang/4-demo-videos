# 智影 MedVision · AI 医学影像分析智能体 (Vision Agent)

> **PyTorch 深度学习 · 图像特征提取 · 视觉模型实践**
>
> 一个“深色临床 HUD”风格的放射科阅片工作站：4 个在 Apple MPS 上微调的专科 CNN、Grad-CAM 可解释性、
> UMAP 特征空间与相似病例检索，以及一个运行在本地 Ollama 上、会自主调用影像工具并输出结构化报告的
> Pydantic AI 视觉智能体。全部本地运行，$0 云成本。
>
> ⚠️ **仅供科研教学演示，非临床诊断。** 数据集均为公开科研数据，患者信息为合成的匿名编号。

![工作站](docs/screenshots/01-workstation.png)

| AI 分析 · 胸片 Grad-CAM | 特征空间 · UMAP + 相似病例 |
|---|---|
| ![胸片分析](docs/screenshots/02-analysis-chest.png) | ![特征空间](docs/screenshots/03-explorer.png) |
| **Vision Agent · 工具调用轨迹** | **Vision Agent · 结构化报告** |
| ![智能体](docs/screenshots/04-agent.png) | ![结构化报告](docs/screenshots/04b-agent-report.png) |
| **报告中心** | **模型实验室** |
| ![报告中心](docs/screenshots/05-reports.png) | ![模型实验室](docs/screenshots/06-models.png) |
| **模型实验室 · 血细胞 8 类** | **批量分析 · SSE 实时进度** |
| ![模型实验室-血细胞](docs/screenshots/06b-models-blood.png) | ![批量分析](docs/screenshots/07-batch.png) |

截图由 `web/scripts/screenshots.mjs`（无头 Playwright，1536×864 @1.25）驱动真实界面生成：真实推理、真实本地 LLM 调用。

---

## 功能 Features

| # | 模块 | 说明 |
|---|------|------|
| 1 | **影像工作站 Viewer** | 4 种模态的样例库（48 例）+ 当日工作列表；拖拽上传 PNG/JPG/TIFF（16 位自动归一化）；Canvas 阅片器：滚轮缩放、平移、窗宽/窗位（左键工具或右键随时调窗）、反相、测距（按模态估算视野）、直方图联动、DICOM 风格四角信息叠加、胸片方位标记 |
| 2 | **AI 分析** | 模态路由器自动识别（或手动指定）→ 专科 CNN；动画概率条；Grad-CAM 叠加（透明度 / jet·inferno·cyan 色图 / 深层·浅层目标层 / 显著区域框）；显著区域的解剖学文字描述；4 个网络层的多层特征图；扫描线动画；推理 / Grad-CAM / 端到端延迟 |
| 3 | **特征空间 Explorer** | 每个模型 ~1,200 例测试集嵌入的 UMAP 散点（按真实类别着色，可缩放、图例过滤、误判高亮）；当前影像实时投影并脉冲显示；悬停缩略图；Top-K 余弦相似病例 + 近邻投票；并排对比弹窗 |
| 4 | **Vision Agent** | Pydantic AI + Ollama `qwen3:4b-instruct-8k`；绑定当前检查；7 个类型化工具：`classify_image` `explain_with_gradcam` `find_similar_cases` `get_model_card` `compare_studies` `list_studies` `draft_report`；工具调用轨迹（参数、耗时、结果摘要、Grad-CAM/相似病例缩略图）→ 流式回答 → 结构化报告卡（检查信息 / 影像所见 / 印象 / 置信度 / 建议）；多轮对话记忆 |
| 5 | **报告中心 Reports** | 工作列表（状态：待分析 / 已分析 / 草稿 / 已签发，检索 + 筛选）；可编辑报告（所见、印象、建议增删）；智能体起草或规则模板起草；保存 / 审核签发 / 撤回；导出 **Markdown** 与 **PDF**（含原图与 Grad-CAM 叠加图、中文字体） |
| 6 | **模型实验室 Model Lab** | 每个模型一张模型卡：网络结构、参数量、权重大小、数据集与类别分布、训练配置、训练曲线（Acc/AUC 与 Loss）、混淆矩阵（% / 例数）、One-vs-Rest ROC 与 AUC、逐类 P/R/F1、MPS vs CPU 延迟、kNN@10；模态路由器卡 |
| 7 | **批量分析 Batch** | 多选样例或拖入多张本地影像 → 后台队列逐张推理 → **SSE 实时进度**（缩略图队列、吞吐、重要发现计数、模态分布）→ 结果表（按模态 / 判读 / 标记 / 置信度阈值 / 与标注不符筛选），点击行回到工作站 |

所有页面数据均来自真实推理与 SQLite 持久化；`POST /api/admin/reset`（或 `./dev.sh reset`）恢复确定性的演示工作列表。

## 架构 Architecture

```mermaid
flowchart LR
  subgraph Web["SvelteKit 3 · Svelte 5 runes · :4400"]
    V[影像工作站<br/>Canvas viewer]
    E[特征空间<br/>d3 + canvas UMAP]
    A[Vision Agent<br/>SSE 流式]
    R[报告中心]
    M[模型实验室<br/>d3 charts]
    B[批量分析<br/>SSE 进度]
  end

  subgraph API["FastAPI · :4401"]
    REST[REST + SSE endpoints]
    SVC[Service 层]
    ENG["Engine (PyTorch · MPS)<br/>router → CNN → Grad-CAM<br/>feature maps · kNN/UMAP 投影"]
    AG["Pydantic AI Agent<br/>typed tools + NativeOutput(ReportDraft)"]
    HUB[BatchHub 队列]
    DB[(SQLite<br/>studies · chat · batches)]
    PDF[fpdf2 报告导出]
  end

  subgraph Local["本地模型 / 数据（无云服务）"]
    W[(models/*<br/>fp16 safetensors<br/>metrics · index · sprite)]
    O[Ollama<br/>qwen3:4b-instruct-8k<br/>/v1 OpenAI 兼容]
  end

  V & E & R & M -- fetch /api --> REST
  A -- POST /api/agent/chat (SSE) --> REST
  B -- /api/batch/:id/events (SSE) --> REST
  REST --> SVC --> ENG
  REST --> AG
  REST --> HUB --> SVC
  AG -- tool calls --> SVC
  AG -- chat completions --> O
  SVC --> DB
  SVC --> PDF
  ENG --> W
```

**一次分析的流水线**：图像 → 手工特征 + 逻辑回归的**模态路由器**（99.9%）→ 对应专科模型前向（forward hooks 捕获 4 个 stage 的激活）→ 对首位类别反向传播得到深层 / 浅层 **Grad-CAM**（裁掉 pad-to-square 的填充区域）→ 显著区域连通域分析与解剖学描述 → 倒数第二层嵌入做 **余弦 Top-K 检索** 与 **kNN 重心投影到已拟合的 UMAP 布局** → 结果 JSON + PNG 产物落盘。

**智能体**：`Agent(OllamaModel("qwen3:4b-instruct-8k"), deps_type=AgentDeps)`，动态 instructions 注入当前检查上下文；工具均为带类型签名的 Python 函数（Pydantic 校验参数）；`draft_report` 内部再调用一个 `output_type=NativeOutput(ReportDraft)` 的子 Agent，让模型按 JSON Schema 输出所见 / 印象 / 建议，再与确定性的检查信息、置信度合并为 `StructuredReport`。`run_stream_events()` 的工具调用、工具结果、文本增量逐条转成 SSE 事件推给前端。若用户意图是“诊断/分析”但模型未调用 `draft_report`，服务端会追加一轮编排提示请它调用；若仍未调用，编排层直接执行同一个 `draft_report` 工具（在轨迹中可见），保证分析类问题总以结构化报告收尾；Ollama 不可用时返回清晰错误，影像功能不受影响。

## 技术栈 Tech stack

| 层 | 技术 |
|---|---|
| 深度学习 | **PyTorch 2** (Apple **MPS**)，**timm**（ResNet-18 / ConvNeXt-Atto / EfficientNet-B0，ImageNet 预训练），safetensors fp16 权重 |
| 训练 | AdamW + warmup/cosine、label smoothing、**全 GPU 的逐样本仿射增强**（`affine_grid`/`grid_sample`）+ 光度抖动，固定随机种子，按 val acc+AUC 选最优 epoch |
| 可解释性 / 特征 | 自实现 Grad-CAM（hooks + retain_grad，双层）、多层特征图、**umap-learn**、scikit-learn（路由器、指标、ROC） |
| 后端 | **FastAPI**（原生 SSE `EventSourceResponse`）、Pydantic v2、SQLite、Pillow、NumPy、fpdf2，**uv** 管理（arm64 CPython 3.12） |
| 智能体 | **Pydantic AI**（typed tools、`NativeOutput` 结构化输出、`run_stream_events`）+ 本地 **Ollama** `qwen3:4b-instruct-8k`（OpenAI 兼容 `/v1`） |
| 前端 | **SvelteKit 3 / Svelte 5 runes** + TypeScript、**Tailwind CSS v4**、**d3**（scales / zoom / quadtree）、Canvas 2D、lucide 图标、JetBrains Mono · IBM Plex Sans · Noto Sans SC（fontsource 本地打包） |
| 验证 / 演示 | Playwright（无头截图）、`tools/demo-recorder`（`demo/demo.mjs`） |

## 模型结果 Model results

测试集为各数据集官方 test split（未参与训练与选模）。MPS 延迟为 batch=1、224×224 单图前向的中位数（`scripts/bench_latency.py`，测量时机器上有其他负载）。训练在 Apple M2 Max (MPS) 上完成，4 个模型总训练时长 **约 30 分钟**，fp16 权重合计 **42 MB**。

| 任务 | 模态 | 模型 (timm) | 参数 | 训练/验证/测试 | Test Acc | Macro AUC | Macro F1 | kNN@10 | MPS 延迟 |
|---|---|---|---|---|---|---|---|---|---|
| 小儿肺炎筛查（2 类） | DX 胸片 | ResNet-18 `a1_in1k` | 11.18M | 4,708 / 524 / 624 | **95.8%** | **0.985** | 0.955 | 97.0% | 3.7 ms |
| 脑肿瘤分型（4 类） | MR 脑 MRI | ConvNeXt-Atto `d2_in1k` | 3.38M | 5,040 / 560 / 1,600 | **94.9%** | **0.974** | 0.948 | 96.8% | 4.2 ms |
| 皮肤病变分类（7 类） | XC 皮肤镜 | EfficientNet-B0 `ra_in1k` | 4.02M | 7,007 / 1,003 / 2,005 | **87.1%** | **0.973** | 0.770 | 81.8% | 11.4 ms |
| 血细胞分型（8 类） | SM 血涂片 | ConvNeXt-Atto `d2_in1k` | 3.38M | 8,000\* / 1,712 / 3,421 | **99.1%** | **0.999** | 0.992 | 98.8% | 6.6 ms |
| 模态路由器（4 类） | — | 184 维手工特征 + LogisticRegression | — | 5,600 / — / 1,200 | **99.9%** | — | — | — | < 1 ms |

\* BloodMNIST 训练集按固定种子随机抽取 8,000 张以控制训练时长。完整的逐类指标、混淆矩阵、ROC 曲线与训练曲线见应用内「模型实验室」或 `models/<task>/metrics.json`。

已知局限：脑 MRI 的胶质瘤召回率为 0.82（Nickparvar 数据集 Testing 目录与 Training 分布存在已知差异，大部分漏判被判为脑膜瘤）；皮肤镜数据严重类别不平衡（黑色素细胞痣占 67%），少数类 F1 较低。

## 数据集与许可 Datasets

| 数据集 | 来源 | 许可 |
|---|---|---|
| PneumoniaMNIST (224) | MedMNIST v3 / MedMNIST+，Zenodo record 10519652（源自 Kermany et al. 2018 小儿胸片） | CC BY 4.0 |
| DermaMNIST (128) | MedMNIST v3（源自 HAM10000） | CC BY-NC 4.0 |
| BloodMNIST (128) | MedMNIST v3（源自 Acevedo et al. 2020） | CC BY 4.0 |
| Brain Tumor MRI | Masoud Nickparvar（figshare + SARTAJ + Br35H），HF 公共镜像 `BJyotibrat/Masoud-Nickparvar-Brain-Tumor-MRI-Dataset` | CC BY 4.0 |

> Yang, J. et al. *MedMNIST v2 — A large-scale lightweight benchmark for 2D and 3D biomedical image classification.* Scientific Data, 2023.

数据集下载到 `data/raw/`（已 gitignore）；仓库只提交训练好的权重、指标、UMAP 索引与 48 张精选样例 PNG（`samples/`）。

## 运行 How to run

前置：macOS arm64（Apple Silicon）、[uv](https://docs.astral.sh/uv/)、Node ≥ 22.17（SvelteKit 3；脚本会自动使用 nvm 中满足版本的 Node）、本地 [Ollama](https://ollama.com)。`setup.sh` 会调用仓库共享的 `tools/ollama/setup.sh` 拉取 `qwen3:4b-instruct` 并创建 `qwen3:4b-instruct-8k`（同一权重，`num_ctx 8192`；OpenAI 兼容 `/v1` 无法按请求传 `num_ctx`，而 Ollama 默认按空闲显存把上下文设到 256K，会占用约 42 GB 内存）。

```bash
cd 04-medvision
./setup.sh              # arm64 venv + uv sync、npm install、下载数据集(~1.3 GB, 可续传)、重建相似病例缓存
./dev.sh                # 启动 FastAPI :4401 + SvelteKit :4400，等待健康检查，预热 MPS 模型与 Ollama
open http://localhost:4400

./dev.sh reset          # 恢复确定性的演示工作列表
./dev.sh status         # 查看服务状态
./dev.sh stop           # 停止
```

- `./setup.sh --retrain`：在 MPS 上从 ImageNet 权重重新训练全部 4 个模型 + 路由器（约 35–45 分钟），并重新生成样例。
- 单独复现某个模型：`cd backend && uv run scripts/train.py --task brain`（`--task all` 训练全部；完成后自动构建 UMAP 索引）。
- 其他脚本：`scripts/train_router.py`、`scripts/build_index.py --task all [--cases-only]`、`scripts/make_samples.py`、`scripts/bench_latency.py`、`scripts/prepare_data.py`。
- 环境变量：`OLLAMA_BASE_URL`（默认 `http://localhost:11434`）、`MEDVISION_CHAT_MODEL`（默认 `qwen3:4b-instruct-8k`）、`MEDVISION_WEB_MODE=dev`（Vite HMR 开发模式）、`MEDVISION_PDF_FONT`（PDF 中文字体路径）。
- API 文档：<http://localhost:4401/docs>。
- 演示录制：`node 04-medvision/demo/demo.mjs`（需先 `./dev.sh`；输出 `videos/04-medvision.mp4`）。

### 质量检查

```bash
cd backend && uv run ruff check . && uv run ruff format --check .
cd web && npm run check          # svelte-check：0 errors / 0 warnings
cd web && node scripts/screenshots.mjs                    # 重新生成 docs/screenshots（需 ./dev.sh 运行中）
```

## 项目结构 Structure

```
04-medvision/
├── setup.sh / dev.sh            # 一次性安装 / 启停（日志 .logs/）
├── backend/
│   ├── medvision/
│   │   ├── api.py               # FastAPI 路由、SSE（智能体 / 批量进度）、BatchHub
│   │   ├── engine.py            # 推理引擎：路由、CNN、Grad-CAM、特征图、检索、UMAP 投影
│   │   ├── agent.py             # Pydantic AI 智能体、类型化工具、报告子 Agent、流式事件
│   │   ├── reports.py           # StructuredReport 模型、模板起草、Markdown / PDF 导出
│   │   ├── service.py / store.py# 业务层、SQLite 持久化、确定性种子数据
│   │   ├── tasks.py             # 4 个任务的类别、严重度、骨干网络与训练超参
│   │   ├── modeling.py          # timm 模型构建、GPU 增强、fp16 权重读写
│   │   ├── regions.py / router.py / imaging.py / data.py / config.py
│   └── scripts/                 # train · train_router · build_index · make_samples · bench_latency · prepare_data
├── models/<task>/               # weights.safetensors(fp16) · metrics.json · index.npz · index_meta.json · sprite.webp
├── models/router.json           # 模态路由器（标准化参数 + 逻辑回归系数）
├── samples/                     # 48 张精选测试集样例 + manifest.json（合成匿名患者信息）
├── web/                         # SvelteKit 前端（routes: / explorer agent reports models batch）
├── demo/demo.mjs                # 演示脚本（tools/demo-recorder）
└── docs/screenshots/            # Playwright 截图
```

## 免责声明 Disclaimer

本项目仅用于深度学习与计算机视觉的科研教学展示。模型在公开的低分辨率科研数据集上训练，未经临床验证，
输出（包括智能体生成的报告）**不能**作为诊断依据。**仅供科研教学演示，非临床诊断。**
