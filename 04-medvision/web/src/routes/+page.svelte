<script lang="ts">
	import { goto } from '$app/navigation';
	import { Play, RefreshCw, BotMessageSquare, ChartScatter, FileText, Cpu, Timer, Crosshair, LoaderCircle, CircleCheck, CircleX } from '@lucide/svelte';
	import Gallery from '#lib/components/Gallery.svelte';
	import ImageViewer from '#lib/components/ImageViewer.svelte';
	import ProbBars from '#lib/components/ProbBars.svelte';
	import Histogram from '#lib/components/Histogram.svelte';
	import ColorizedImage from '#lib/components/ColorizedImage.svelte';
	import { app, ARCH_NAME, FLAG_ZH, FOV, TASK_SHORT, fmtPct } from '#lib/state.svelte.ts';
	import { gradientCss } from '#lib/colormap.ts';
	import { api } from '#lib/api.ts';
	import type { TaskKey } from '#lib/types.ts';

	let viewer = $state<ReturnType<typeof ImageViewer>>();
	let histogram = $state<number[]>([]);
	let win = $state({ w: 255, l: 128 });
	let drafting = $state(false);

	const st = $derived(app.current);
	const a = $derived(st?.analysis ?? null);
	const heatUrl = $derived(a ? a.artifacts[app.camLayer === 'deep' ? 'cam_deep' : 'cam_fine'] : null);
	const modalities: ('auto' | TaskKey)[] = ['auto', 'pneumonia', 'brain', 'derma', 'blood'];

	const overlay = $derived.by(() => {
		if (!st) return null;
		const task = a ? app.taskMap[a.task] : null;
		return {
			tl: [st.patient.id, `${st.patient.sex} · ${st.patient.age}`, `${st.id} · ${st.accession}`, task ? `${task.modality} · ${task.body_part}` : 'MOD —'],
			tr: ['智影 MedVision Lab', st.created_at.slice(0, 19).replace('T', ' '), `SE 1 · IM 1 · ${st.source.toUpperCase()}`, `${st.width}×${st.height} · ${st.channels === 1 ? 'MONO2' : 'RGB'}`],
			br: a
				? [`AI ${ARCH_NAME[a.model.arch] ?? a.model.arch}`, `Grad-CAM ${a.cam_layers[app.camLayer].layer} ${a.cam_layers[app.camLayer].grid}`, '仅供科研教学演示']
				: ['AI —', '仅供科研教学演示']
		};
	});

	async function run() {
		if (!st) return;
		const res = await app.analyze(st.id, app.modality);
		if (res?.analysis) {
			const t = res.analysis;
			app.toast(t.flag === 'critical' ? 'warn' : 'ok', `${res.id} 分析完成：${t.top.zh} ${fmtPct(t.top.prob)} · ${t.latency.inference_ms.toFixed(1)} ms`);
		}
	}

	async function draftReport() {
		if (!st) return;
		drafting = true;
		try {
			const res = st.report ? st : await api.templateReport(st.id);
			app.upsert(res);
			goto('/reports');
		} catch (e) {
			app.error(e);
		} finally {
			drafting = false;
		}
	}

	function onKey(e: KeyboardEvent) {
		const t = e.target as HTMLElement;
		if (t.closest('input, textarea, select, [contenteditable]')) return;
		const k = e.key.toLowerCase();
		if (k === 'r') viewer?.reset();
		else if (k === 'i') viewer?.toggleInvert();
		else if (k === 'h') app.showHeat = !app.showHeat;
		else if (k === '1') viewer?.setTool('pan');
		else if (k === '2') viewer?.setTool('zoom');
		else if (k === '3') viewer?.setTool('wl');
		else if (k === '4') viewer?.setTool('ruler');
		else if (k === 'enter' && st && !app.analyzing) run();
	}
</script>

<svelte:window onkeydown={onKey} />

<div class="grid h-full grid-cols-[276px_minmax(0,1fr)_372px] gap-3">
	<!-- left: gallery -->
	<section class="panel flex min-h-0 flex-col">
		<div class="panel-title border-b border-line px-3 py-2.5"><b>影像工作站</b> PACS · STUDIES</div>
		<div class="min-h-0 flex-1"><Gallery /></div>
	</section>

	<!-- center: viewer + feature maps -->
	<section class="flex min-h-0 flex-col gap-3">
		<div class="panel flex min-h-0 flex-1 flex-col p-1.5">
			<div class="flex items-center gap-3 px-2 pt-1 pb-2">
				<div class="panel-title"><b>{st ? st.filename : '未选择影像'}</b></div>
				{#if st}
					<span class="chip">{st.status_zh}</span>
					{#if st.ground_truth}<span class="chip">金标准 · {app.samples.find((s) => s.id === st.sample_id)?.label_zh ?? st.ground_truth}</span>{/if}
				{/if}
				<div class="ml-auto flex items-center gap-2 text-[11px] text-dim">
					<span class="num">滚轮缩放 · 右键拖动调窗 · 双击适配 · 快捷键 1-4 / I / H / R</span>
				</div>
			</div>
			<div class="relative min-h-0 flex-1">
				<ImageViewer
					bind:this={viewer}
					bind:histogram
					bind:window={win}
					src={st?.image_url ?? null}
					heatmap={heatUrl}
					showHeat={app.showHeat && !!a}
					heatOpacity={app.heatOpacity}
					cmap={app.cmap}
					bbox={a?.region.bbox ?? null}
					showBox={app.showBox}
					scanning={app.analyzing}
					{overlay}
					orientation={a?.task === 'pneumonia' ? { left: 'R', right: 'L' } : null}
					fov={a ? FOV[a.task] : null}
					onToggleHeat={() => (app.showHeat = !app.showHeat)}
					onToggleBox={() => (app.showBox = !app.showBox)}
				/>
			</div>
		</div>

		<div class="panel grid h-[214px] shrink-0 grid-cols-[minmax(0,1fr)_230px] gap-3 p-3">
			<div class="flex min-w-0 flex-col">
				<div class="panel-title mb-2">
					<b>多层特征图</b> FEATURE MAPS · 图像特征提取
					{#if a}<span class="ml-auto num normal-case tracking-normal text-dim">每层激活最强 16 通道 · 浅层纹理 → 深层语义</span>{/if}
				</div>
				{#if a}
					<div class="grid min-h-0 flex-1 grid-cols-4 grid-rows-1 gap-3" data-demo="feature-maps">
						{#each a.feature_maps as fm, i (fm.layer)}
							<div class="group flex min-h-0 flex-col animate-rise" style="animation-delay: {i * 90}ms">
								<div class="relative min-h-0 flex-1 overflow-hidden rounded-[3px] border border-line bg-black">
									<ColorizedImage src={a.artifacts[`fmap_${i}`]} cmap="cyan" alt={fm.label} class="absolute inset-0 h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.06]" />
								</div>
								<div class="mt-1 flex items-baseline justify-between gap-1 overflow-hidden whitespace-nowrap num text-[10px]">
									<span class="truncate text-cyan">{fm.label}</span>
									<span class="text-dim">{fm.shape[0]}·{fm.shape[1]}²</span>
								</div>
							</div>
						{/each}
					</div>
				{:else}
					<div class="grid flex-1 grid-cols-4 gap-3">
						{#each [0, 1, 2, 3] as i (i)}<div class="rounded-[3px] border border-dashed border-line bg-black/30"></div>{/each}
					</div>
				{/if}
			</div>
			<div class="flex flex-col border-l border-line pl-3">
				<div class="panel-title mb-2"><b>灰度直方图</b> HISTOGRAM</div>
				{#if histogram.length}
					<Histogram bins={histogram} window={win} />
				{:else}
					<div class="skeleton h-[74px]"></div>
				{/if}
				<div class="mt-auto grid grid-cols-2 gap-1 num text-[10.5px] text-mute">
					<span>窗宽 W <b class="text-ink">{win.w.toFixed(0)}</b></span>
					<span>窗位 L <b class="text-ink">{win.l.toFixed(0)}</b></span>
				</div>
			</div>
		</div>
	</section>

	<!-- right: AI analysis -->
	<section class="panel flex min-h-0 flex-col" data-demo="analysis-panel" data-state={app.analyzing ? 'running' : a ? 'done' : st ? 'ready' : 'empty'} data-study={st?.id ?? ''} data-sample={st?.sample_id ?? ''}>
		<div class="panel-title border-b border-line px-4 py-2.5"><b>AI 分析</b> INFERENCE · GRAD-CAM</div>
		<div class="min-h-0 flex-1 overflow-y-auto px-4 py-3">
			<div class="kpi-label mb-1.5">模态 / 专科模型</div>
			<div class="seg mb-3 w-full" data-demo="modality">
				{#each modalities as m (m)}
					<button class="flex-1" aria-pressed={app.modality === m} onclick={() => (app.modality = m)} data-demo="modality-{m}">
						{m === 'auto' ? '自动' : TASK_SHORT[m]}
					</button>
				{/each}
			</div>
			<button class="btn btn-primary mb-4 h-10 w-full text-[13.5px]" disabled={!st || app.analyzing} onclick={run} data-demo="analyze">
				{#if app.analyzing}
					<LoaderCircle size={16} class="animate-spin" /> 推理中…
				{:else if a}
					<RefreshCw size={15} /> 重新分析
				{:else}
					<Play size={15} /> 开始分析
				{/if}
			</button>

			{#if a && st}
				{#key a.analyzed_at}
					<div class="mb-4 animate-rise rounded-md border p-3 {a.flag === 'critical' ? 'border-crit/50 bg-crit/[0.06]' : a.flag === 'warning' ? 'border-amber/50 bg-amber/[0.05]' : 'border-ok/40 bg-ok/[0.04]'}" data-demo="result-card">
						<div class="flex items-start justify-between">
							<div>
								<div class="kpi-label">AI 首位判读</div>
								<div class="mt-1 text-[22px] leading-tight font-semibold sev-{a.top.severity}">{a.top.zh}</div>
								<div class="num text-[11px] text-dim">{a.top.en}</div>
							</div>
							<div class="text-right">
								<div class="num text-[26px] leading-none font-bold text-ink">{(a.top.prob * 100).toFixed(1)}<span class="text-[14px] text-mute">%</span></div>
								<div class="mt-1.5 flex justify-end gap-1">
									<span class="chip sev-{a.flag}" style="border-color: currentColor">{FLAG_ZH[a.flag]}</span>
									<span class="chip">置信度 {a.confidence_level}</span>
								</div>
							</div>
						</div>
						<div class="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
							<span class="chip" title="模态路由（scikit-learn 逻辑回归）">{a.auto ? '自动路由' : '手动指定'} → {a.modality_zh} {a.auto ? fmtPct(a.router_conf) : ''}</span>
							{#if a.ground_truth}
								{@const ok = a.ground_truth === a.top.key}
								<span class="chip {ok ? 'text-ok' : 'text-crit'}">
									{#if ok}<CircleCheck size={11} />{:else}<CircleX size={11} />{/if}
									金标准 {a.probs.find((p) => p.key === a.ground_truth)?.zh}
								</span>
							{/if}
						</div>
					</div>

					<div class="kpi-label mb-2">类别概率 · SOFTMAX</div>
					<div class="mb-4"><ProbBars probs={a.probs} top={a.top.key} groundTruth={a.ground_truth ?? null} /></div>
				{/key}

				<div class="mb-2 flex items-center justify-between">
					<span class="kpi-label">Grad-CAM 可解释性</span>
					<label class="flex items-center gap-1.5 text-[11.5px] text-mute">
						<input type="checkbox" bind:checked={app.showHeat} class="accent-cyan" data-demo="heat-toggle" /> 显示热力图
					</label>
				</div>
				<div class="mb-3 rounded-md border border-line bg-black/20 p-3">
					<div class="mb-2 flex items-center gap-3">
						<span class="w-12 text-[11.5px] text-mute">透明度</span>
						<input type="range" min="0" max="1" step="0.01" bind:value={app.heatOpacity} class="flex-1" data-demo="heat-opacity" />
						<span class="num w-9 text-right text-[11px]">{Math.round(app.heatOpacity * 100)}%</span>
					</div>
					<div class="mb-2 flex items-center gap-3">
						<span class="w-12 text-[11.5px] text-mute">色图</span>
						<div class="seg flex-1">
							{#each ['jet', 'inferno', 'cyan'] as const as c (c)}
								<button class="flex flex-1 items-center justify-center gap-1.5" aria-pressed={app.cmap === c} onclick={() => (app.cmap = c)} data-demo="cmap-{c}">
									<span class="h-2 w-6 rounded-sm" style="background: {gradientCss(c)}"></span>{c}
								</button>
							{/each}
						</div>
					</div>
					<div class="flex items-center gap-3">
						<span class="w-12 text-[11.5px] text-mute">目标层</span>
						<div class="seg flex-1">
							<button class="flex-1" aria-pressed={app.camLayer === 'deep'} onclick={() => (app.camLayer = 'deep')} data-demo="layer-deep">
								深层 <span class="num text-[10px] text-dim">{a.cam_layers.deep.grid}</span>
							</button>
							<button class="flex-1" aria-pressed={app.camLayer === 'fine'} onclick={() => (app.camLayer = 'fine')} data-demo="layer-fine">
								浅层 <span class="num text-[10px] text-dim">{a.cam_layers.fine.grid}</span>
							</button>
						</div>
					</div>
				</div>

				<div class="mb-4 rounded-md border border-cyan/20 bg-cyan/[0.03] p-3" data-demo="region">
					<div class="mb-1 flex items-center gap-1.5 text-[12px] text-cyan"><Crosshair size={13} /> 显著区域</div>
					<div class="text-[13px] leading-snug text-ink">{a.region.description}</div>
					<div class="mt-2 grid grid-cols-3 gap-2 num text-[10.5px]">
						<div><div class="text-dim">面积</div><div class="text-ink">{a.region.area_pct.toFixed(1)}%</div></div>
						<div><div class="text-dim">质心 x,y</div><div class="text-ink">{a.region.centroid[0].toFixed(2)}, {a.region.centroid[1].toFixed(2)}</div></div>
						<div><div class="text-dim">形态</div><div class="text-ink">{a.region.focality} · {a.region.components}</div></div>
					</div>
				</div>

				<div class="mb-4 grid grid-cols-3 gap-2" data-demo="latency">
					<div class="rounded-md border border-line bg-black/20 px-2.5 py-2">
						<div class="kpi-label flex items-center gap-1"><Timer size={10} /> 推理</div>
						<div class="num text-[17px] text-cyan glow-text">{a.latency.inference_ms.toFixed(1)}<span class="text-[10px] text-mute"> ms</span></div>
					</div>
					<div class="rounded-md border border-line bg-black/20 px-2.5 py-2">
						<div class="kpi-label">Grad-CAM</div>
						<div class="num text-[17px]">{a.latency.gradcam_ms.toFixed(0)}<span class="text-[10px] text-mute"> ms</span></div>
					</div>
					<div class="rounded-md border border-line bg-black/20 px-2.5 py-2">
						<div class="kpi-label">端到端</div>
						<div class="num text-[17px]">{a.latency.total_ms.toFixed(0)}<span class="text-[10px] text-mute"> ms</span></div>
					</div>
				</div>
				<div class="mb-4 flex items-center gap-2 text-[11px] text-mute">
					<Cpu size={13} class="text-teal" />
					<span class="num">{ARCH_NAME[a.model.arch]} · {(a.model.params / 1e6).toFixed(2)}M · {a.model.input} · {a.latency.device.toUpperCase()}</span>
					<span class="ml-auto num text-dim">AUC {a.model.test_auc.toFixed(3)}</span>
				</div>

				<div class="grid grid-cols-3 gap-2">
					<button class="btn flex-col !h-auto py-2" onclick={() => goto('/agent')} data-demo="goto-agent"><BotMessageSquare size={16} class="text-cyan" /> 问智能体</button>
					<button class="btn flex-col !h-auto py-2" onclick={() => goto('/explorer')} data-demo="goto-explorer"><ChartScatter size={16} class="text-cyan" /> 特征空间</button>
					<button class="btn flex-col !h-auto py-2" onclick={draftReport} disabled={drafting} data-demo="goto-report"><FileText size={16} class="text-cyan" /> 生成报告</button>
				</div>
			{:else if st}
				<div class="mt-6 flex flex-col items-center gap-3 text-center text-mute">
					<div class="relative grid h-20 w-20 place-items-center">
						<div class="absolute inset-0 rounded-full border border-cyan/30 animate-pulse-ring"></div>
						<div class="absolute inset-2 rounded-full border border-cyan/50"></div>
						<Play size={22} class="text-cyan" />
					</div>
					<div class="text-[13px] text-ink">影像已载入，等待 AI 分析</div>
					<div class="max-w-[260px] text-[11.5px] leading-relaxed text-dim">
						模态路由器自动选择专科模型（ResNet-18 / ConvNeXt-Atto / EfficientNet-B0），输出类别概率、Grad-CAM 热力图与多层特征图。
					</div>
				</div>
			{/if}
		</div>
	</section>
</div>
