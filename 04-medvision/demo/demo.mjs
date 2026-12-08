// 智影 MedVision — scripted product demo (~4-5 min).
// Prereq: ./dev.sh running (web :4400, API :4401, local Ollama).  Run:
//   node 04-medvision/demo/demo.mjs            → videos/04-medvision.mp4
//   DEMO_DRY=1 node 04-medvision/demo/demo.mjs  (no capture, fast check)
import { record } from '../../tools/demo-recorder/index.mjs';

const WEB = process.env.MEDVISION_WEB ?? 'http://localhost:4400';
const API = process.env.MEDVISION_API ?? 'http://localhost:4401';
const $ = (name) => `[data-demo="${name}"]`;

// Deterministic start: restore the seeded worklist before the browser opens (not part of the video).
const health = await fetch(`${API}/api/health`).catch(() => null);
if (!health?.ok) throw new Error(`MedVision API not reachable at ${API} — run ./dev.sh first`);
const reset = await fetch(`${API}/api/admin/reset`, { method: 'POST' });
if (!reset.ok) throw new Error(`reset failed: ${reset.status}`);

await record(
	{
		name: '04-medvision',
		url: `${WEB}/`,
		accent: '#22D3EE',
		accent2: '#2DD4BF',
		colorScheme: 'dark',
		intro: {
			kicker: 'Project 04 · Demo',
			title: '智影 MedVision',
			subtitle: 'AI 医学影像分析智能体 · Vision Agent',
			chips: ['PyTorch · MPS', 'timm CNN 微调', 'Grad-CAM', 'UMAP 特征空间', 'Pydantic AI', 'Ollama · Qwen3', 'FastAPI', 'SvelteKit 5']
		}
	},
	async (demo) => {
		const page = demo.page;
		const canvas = $('viewer-canvas');
		const at = async (sel, fx, fy) => {
			const b = await page.locator(sel).first().boundingBox();
			return { x: b.x + b.width * fx, y: b.y + b.height * fy };
		};

		// ── 1. Viewer ─────────────────────────────────────────────────────
		await demo.chapter('影像工作站', 'PACS 工作列表 · Canvas 阅片器 · 窗宽窗位 / 测量');
		await demo.caption('四种模态、48 例公开数据集样例 + 当日工作列表', { sub: 'PneumoniaMNIST · Brain Tumor MRI · DermaMNIST · BloodMNIST' });
		await demo.click($('filter-pneumonia'));
		await demo.click($('sample-pneumonia-03'));
		await demo.waitFor(`${$('analysis-panel')}[data-sample="pneumonia-03"][data-state="ready"]`);
		await demo.wait(900);
		await demo.caption('滚轮缩放、拖动平移 — 四角叠加 DICOM 风格检查信息', { sub: 'HTML5 Canvas · 高 DPI 渲染' });
		await demo.scroll(-520, { target: canvas, ms: 1100 });
		await demo.drag(await at(canvas, 0.5, 0.5), await at(canvas, 0.58, 0.44), { ms: 700 });
		await demo.click($('tool-wl'));
		await demo.caption('窗宽 / 窗位：左右拖动调窗宽、上下调窗位，直方图实时联动', { sub: '像素级 LUT 重映射' });
		await demo.drag(await at(canvas, 0.45, 0.5), await at(canvas, 0.3, 0.62), { ms: 1100 });
		await demo.highlight($('histogram'), 1400);
		await demo.click($('tool-invert'));
		await demo.wait(700);
		await demo.click($('tool-invert'));
		await demo.click($('tool-reset'));
		await demo.click($('tool-ruler'));
		await demo.caption('测距工具（按模态估算视野尺寸）');
		await demo.drag(await at(canvas, 0.36, 0.38), await at(canvas, 0.62, 0.66), { ms: 900 });
		await demo.wait(800);
		await demo.click($('tool-clear'));
		await demo.click($('tool-pan'));

		// ── 2. AI analysis ────────────────────────────────────────────────
		await demo.chapter('AI 分析', '模态自动路由 → 专科 CNN → Grad-CAM → 多层特征图');
		await demo.caption('一键分析：路由器识别模态，调用 ImageNet 预训练、在 MPS 上微调的专科模型', { sub: 'ResNet-18 · 胸片肺炎二分类 · 测试集 AUC 0.985' });
		await demo.click($('analyze'));
		await demo.waitFor(`${$('analysis-panel')}[data-state="done"]`, { timeout: 60_000 });
		await demo.wait(700);
		await demo.highlight($('result-card'), 1600);
		await demo.highlight($('prob-bars'), 1200);
		await demo.caption('Grad-CAM 热力图叠加：可调透明度、色图与目标层', { sub: '前向 hook + 反向梯度加权 · 约 30 ms' });
		await demo.drag($('heat-opacity'), await at($('heat-opacity'), 0.85, 0.5), { ms: 700 });
		await demo.click($('cmap-inferno'));
		await demo.click($('layer-fine'));
		await demo.wait(900);
		await demo.click($('layer-deep'));
		await demo.click($('cmap-jet'));
		await demo.highlight($('region'), 1800);
		await demo.caption('多层特征图：浅层纹理 → 深层语义（每层激活最强的 16 个通道）', { sub: '图像特征提取 · 推理延迟实测' });
		await demo.highlight($('feature-maps'), 2000);
		await demo.highlight($('latency'), 1400);

		await demo.caption('换一种模态：脑 MRI，自动路由到 ConvNeXt-Atto 肿瘤四分类');
		await demo.click($('filter-brain'));
		await demo.click($('sample-brain-01'));
		await demo.waitFor(`${$('analysis-panel')}[data-sample="brain-01"][data-state="ready"]`);
		await demo.click($('analyze'));
		await demo.waitFor(`${$('analysis-panel')}[data-state="done"]`, { timeout: 60_000 });
		await demo.wait(1800);

		// ── 3. Embedding explorer ─────────────────────────────────────────
		await demo.chapter('特征空间', 'UMAP 可视化 · 当前影像投影 · 相似病例检索');
		await demo.click($('goto-explorer'));
		await demo.waitFor($('umap'));
		await demo.waitFor($('umap-current'), { timeout: 30_000 });
		await demo.caption('1,200 例测试集的 CNN 嵌入经 UMAP 降维，按真实类别着色；当前影像实时投影（脉冲点）', {
			sub: 'penultimate-layer embedding · cosine · kNN 投影'
		});
		await demo.wait(1500);
		const umap = $('umap');
		await demo.hover(await at(umap, 0.3, 0.35), { holdMs: 900 });
		await demo.hover(await at(umap, 0.62, 0.58), { holdMs: 900 });
		await demo.hover(await at(umap, 0.7, 0.3), { holdMs: 900 });
		await demo.caption('Top-K 余弦相似病例：相似度、标签与近邻投票');
		await demo.highlight($('neighbors'), 1500);
		await demo.click($('neighbor-1'));
		await demo.waitFor($('compare-modal'));
		await demo.wait(2200);
		await demo.click($('compare-close'));
		await demo.click($('toggle-errors'));
		await demo.wait(1200);
		await demo.click($('embed-task-blood'));
		await demo.caption('切换到血细胞模型：8 类细胞在特征空间中清晰成簇（kNN@10 准确率 98.8%）');
		await demo.wait(2200);
		await demo.click($('embed-task-brain'));
		await demo.wait(800);

		// ── 4. Vision Agent ───────────────────────────────────────────────
		await demo.chapter('Vision Agent', 'Pydantic AI · 本地 Ollama Qwen3 · 类型化工具调用');
		await demo.click($('nav-agent'));
		await demo.waitFor($('chat-input'));
		await demo.caption('智能体绑定当前检查，自主调用分类 / Grad-CAM / 相似病例 / 报告工具', {
			sub: 'qwen3:4b-instruct-8k · OpenAI 兼容接口 · SSE 实时推送工具事件与 token',
			position: 'top'
		});
		await demo.click($('prompt-0'));
		await demo.waitFor($('tool-trace'), { timeout: 120_000 });
		await demo.waitFor(`${$('chat-log')}[data-state="done"]`, { timeout: 240_000 });
		await demo.wait(800);
		await demo.highlight($('tool-trace'), 1800);
		await demo.caption('结构化报告：NativeOutput(ReportDraft) 约束为 JSON Schema —— 检查信息 / 影像所见 / 印象 / 置信度 / 建议', {
			position: 'top'
		});
		await demo.scroll(700, { target: $('chat-log') });
		await demo.highlight($('report-card'), 2200);
		await demo.caption('追问模型可靠性 —— get_model_card 返回测试集指标', { position: 'top' });
		await demo.type($('chat-input'), '这个模型对胶质瘤的召回率是多少？可靠吗？', { delay: 45, enter: true });
		await demo.waitFor(`${$('chat-log')}[data-state="done"][data-turns="4"]`, { timeout: 180_000 });
		await demo.scroll(900, { target: $('chat-log') });
		await demo.wait(2500);

		// ── 5. Reports ────────────────────────────────────────────────────
		await demo.chapter('报告中心', '工作列表 · 可编辑报告 · 审核签发 · 导出 Markdown / PDF');
		await demo.click($('nav-reports'));
		await demo.waitFor(`${$('report-editor')}:not([data-state="busy"])`, { timeout: 30_000 });
		if ((await page.locator($('report-editor')).getAttribute('data-state')) === 'empty') {
			// the LLM skipped draft_report — let the agent draft it from the reports page instead
			await demo.click($('agent-draft'));
		}
		await demo.waitFor(`${$('report-editor')}[data-state="draft"]`, { timeout: 180_000 });
		await demo.caption('医师复核 AI 草稿：修改印象、补充建议，然后签发');
		await demo.click($('edit-impression'));
		await page.locator($('edit-impression')).evaluate((el) => el.setSelectionRange(el.value.length, el.value.length));
		await page.keyboard.type('（已结合临床复核）', { delay: 70 });
		await demo.wait(400);
		await demo.click($('add-rec'));
		await page.locator('[data-demo^="rec-"]').last().waitFor();
		await demo.type(page.locator('[data-demo^="rec-"]').last(), '3 个月后复查 MRI 平扫 + 增强', { delay: 50 });
		await demo.click($('save-report'));
		await demo.wait(700);
		await demo.click($('finalize'));
		await demo.waitFor(`${$('report-editor')}[data-state="final"]`);
		await demo.wait(900);
		await demo.caption('一键导出 Markdown / PDF（含原图与 Grad-CAM 叠加图）', { sub: 'fpdf2 · 中文字体内嵌' });
		await demo.click($('export-md'));
		await demo.click($('export-pdf'));
		await demo.click($('status-final'));
		await demo.wait(1200);
		await demo.click($('status-all'));
		await demo.wait(600);

		// ── 6. Model lab ──────────────────────────────────────────────────
		await demo.chapter('模型实验室', '4 个专科模型 + 模态路由器 · 可复现训练');
		await demo.click($('nav-models'));
		await demo.waitFor($('training-curves'));
		await demo.caption('每个模型的完整模型卡：结构、参数量、数据集、训练曲线、混淆矩阵、ROC、逐类指标、MPS vs CPU 延迟', {
			sub: 'uv run scripts/train.py --task <name> · 固定随机种子'
		});
		await demo.wait(1500);
		await demo.click($('curve-loss'));
		await demo.wait(1000);
		await demo.click($('curve-acc'));
		await demo.hover(await at($('confusion'), 0.55, 0.32), { holdMs: 1200 });
		await demo.hover($('roc-glioma'), { holdMs: 1200 });
		await demo.click($('model-pneumonia'));
		await demo.wait(1400);
		await demo.click($('model-derma'));
		await demo.wait(1400);
		await demo.click($('model-blood'));
		await demo.click($('cm-count'));
		await demo.wait(1400);
		await demo.highlight($('router-card'), 1600);

		// ── 7. Batch ──────────────────────────────────────────────────────
		await demo.chapter('批量分析', '队列处理 · SSE 实时进度 · 结果筛选');
		await demo.click($('nav-batch'));
		await demo.waitFor($('batch-start'));
		await demo.caption('一次选择所有疑难 + 危急样例，提交批量队列（也支持拖入多张本地影像）');
		await demo.click($('select-hard'));
		await demo.click($('pick-blood-05'));
		await demo.click($('pick-derma-11'));
		await demo.click($('batch-start'));
		await demo.waitFor(`${$('batch-progress')}[data-state="running"]`, { timeout: 20_000 });
		await demo.caption('后端逐张推理，进度经 Server-Sent Events 实时推送', { sub: '自动路由 · 推理 + Grad-CAM · 重要发现标红' });
		await demo.waitFor(`${$('batch-progress')}[data-state="done"]`, { timeout: 180_000 });
		await demo.wait(1200);
		await demo.caption('按模态 / 判读 / 标记 / 置信度筛选结果');
		await demo.click($('f-flag-critical'));
		await demo.wait(1200);
		await demo.drag($('f-conf'), await at($('f-conf'), 0.95, 0.5), { ms: 700 });
		await demo.wait(1000);
		await demo.click($('f-flag-all'));
		await demo.drag($('f-conf'), await at($('f-conf'), 0.02, 0.5), { ms: 500 });
		await demo.click(page.locator('[data-demo^="result-"]').first());
		await demo.waitFor(`${$('analysis-panel')}[data-state="done"]`);
		await demo.caption('点击任一结果直接回到工作站阅片 —— 仅供科研教学演示，非临床诊断');
		await demo.wait(2500);

		await demo.finish({
			outro: {
				title: '智影 MedVision',
				subtitle: 'PyTorch 深度学习 · 图像特征提取 · 视觉模型实践',
				lines: ['4 个微调 CNN · Grad-CAM · UMAP · Pydantic AI Vision Agent', '全部本地运行 · Apple MPS + Ollama', '仅供科研教学演示，非临床诊断']
			}
		});
	}
);
