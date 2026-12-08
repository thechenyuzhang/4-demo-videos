<script lang="ts">
	import { onMount } from 'svelte';
	import { Cpu, Database, Timer, Layers, Route, Gauge, ArrowRight } from '@lucide/svelte';
	import { api } from '#lib/api.ts';
	import { app, ARCH_NAME, TASK_SHORT, CLASS_PALETTE, SEVERITY_COLOR, fmtPct } from '#lib/state.svelte.ts';
	import type { ModelCard, RouterCard, TaskKey } from '#lib/types.ts';
	import LineChart from '#lib/components/LineChart.svelte';
	import ConfusionMatrix from '#lib/components/ConfusionMatrix.svelte';
	import RocChart from '#lib/components/RocChart.svelte';

	let models = $state<ModelCard[]>([]);
	let router = $state<RouterCard | null>(null);
	let sel = $state<TaskKey>('pneumonia');
	let normalize = $state(true);
	let curveMode = $state<'acc' | 'loss'>('acc');
	let loading = $state(true);
	let cmW = $state(0);
	let cmH = $state(0);

	const card = $derived(models.find((m) => m.task === sel) ?? models[0]);
	const names = $derived(card ? card.classes.map((c) => c.zh) : []);

	const STAGES: Record<string, { name: string; dim: string }[]> = {
		resnet18: [
			{ name: 'Stem', dim: '7×7 conv · 64' },
			{ name: 'layer1', dim: '56² · 64' },
			{ name: 'layer2', dim: '28² · 128' },
			{ name: 'layer3', dim: '14² · 256' },
			{ name: 'layer4', dim: '7² · 512' },
			{ name: 'GAP+FC', dim: '512 → C' }
		],
		convnext_atto: [
			{ name: 'Patchify', dim: '4×4 · 40' },
			{ name: 'stage0', dim: '56² · 40' },
			{ name: 'stage1', dim: '28² · 80' },
			{ name: 'stage2', dim: '14² · 160' },
			{ name: 'stage3', dim: '7² · 320' },
			{ name: 'GAP+LN', dim: '320 → C' }
		],
		efficientnet_b0: [
			{ name: 'Stem', dim: '3×3 · 32' },
			{ name: 'MBConv1-2', dim: '112²→56²' },
			{ name: 'MBConv3-4', dim: '28²→14²' },
			{ name: 'MBConv5-7', dim: '14²→7² · 320' },
			{ name: 'Conv1×1', dim: '7² · 1280' },
			{ name: 'GAP+FC', dim: '1280 → C' }
		]
	};
	const ROUTER_LABELS = ['胸片', '脑MRI', '皮肤镜', '血涂片'];

	onMount(async () => {
		try {
			const res = await api.models();
			models = res.models;
			router = res.router;
			const cur = app.current?.analysis?.task;
			if (cur && models.some((m) => m.task === cur)) sel = cur;
			else if (models.length) sel = models[0].task;
		} catch (e) {
			app.error(e);
		} finally {
			loading = false;
		}
	});

	const fmtParams = (p: number) => `${(p / 1e6).toFixed(2)}M`;
	const fmtDur = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}m${String(Math.round(s % 60)).padStart(2, '0')}s` : `${s.toFixed(0)}s`);
	const totalTrain = $derived(models.reduce((a, m) => a + m.train_time_s, 0));
	const totalMb = $derived(models.reduce((a, m) => a + m.weights_mb, 0));
</script>

{#if loading}
	<div class="grid h-full place-items-center text-dim">加载模型指标…</div>
{:else if !card}
	<div class="grid h-full place-items-center text-dim">尚无已训练模型 — 运行 <code class="num">uv run scripts/train.py --task all</code></div>
{:else}
	<div class="flex h-full min-h-0 flex-col gap-3">
		<!-- model strip -->
		<div class="grid shrink-0 grid-cols-[repeat(4,minmax(0,1fr))_minmax(0,0.9fr)] gap-3">
			{#each models as m (m.task)}
				<button
					class="panel group relative px-4 py-3 text-left transition {sel === m.task ? 'ring-1 ring-cyan/60 shadow-[0_0_24px_-8px_rgba(34,211,238,0.6)]' : 'opacity-80 hover:opacity-100'}"
					onclick={() => (sel = m.task)}
					data-demo="model-{m.task}"
				>
					<div class="flex items-center gap-2">
						<span class="chip text-cyan">{m.modality}</span>
						<span class="text-[13px] font-semibold">{TASK_SHORT[m.task]}</span>
						<span class="truncate text-[11px] text-dim">{m.title_zh}</span>
					</div>
					<div class="mt-2 grid grid-cols-4 gap-2">
						<div><div class="kpi-label">Acc</div><div class="num text-[18px] {sel === m.task ? 'glow-text text-cyan' : 'text-ink'}">{fmtPct(m.test.acc)}</div></div>
						<div><div class="kpi-label">AUC</div><div class="num text-[18px] text-ink">{m.test.auc_macro.toFixed(3)}</div></div>
						<div><div class="kpi-label">参数</div><div class="num text-[15px] leading-[27px] text-mute">{fmtParams(m.params)}</div></div>
						<div><div class="kpi-label">MPS</div><div class="num text-[15px] leading-[27px] text-mute">{m.latency.mps_ms.toFixed(1)}ms</div></div>
					</div>
					<div class="mt-1.5 truncate num text-[10.5px] text-dim">{ARCH_NAME[m.arch] ?? m.arch} · {m.classes.length} 类 · {m.dataset.test.toLocaleString()} 测试</div>
				</button>
			{/each}
			<div class="panel px-4 py-3" data-demo="router-card">
				<div class="flex items-center gap-2"><Route size={14} class="text-teal" /><span class="text-[13px] font-semibold">模态路由器</span><span class="text-[11px] text-dim">Modality Router</span></div>
				{#if router}
					<div class="mt-2 flex items-end gap-4">
						<div><div class="kpi-label">Acc</div><div class="num text-[18px] text-teal">{fmtPct(router.test_acc)}</div></div>
						<div class="num text-[10.5px] leading-tight text-dim">{router.train_samples} 训练 · {router.test_samples} 测试<br />手工特征 + LogReg</div>
					</div>
					<div class="mt-1.5 flex gap-1">
						{#each router.confusion as row, i (i)}
							{@const tot = row.reduce((a, b) => a + b, 0) || 1}
							<div class="flex-1 rounded-sm bg-white/5 px-1 py-0.5 text-center text-[10px]" title="{ROUTER_LABELS[i]} recall">
								<span class="text-dim">{ROUTER_LABELS[i]}</span> <span class="num text-ink">{((row[i] / tot) * 100).toFixed(0)}</span>
							</div>
						{/each}
					</div>
				{:else}
					<div class="mt-3 text-[11.5px] text-dim">未训练 — 运行 scripts/train_router.py</div>
				{/if}
			</div>
		</div>

		<!-- detail -->
		<div class="grid min-h-0 flex-1 grid-cols-[400px_minmax(0,1fr)_minmax(0,1.05fr)] gap-3">
			<!-- model card -->
			<section class="panel flex min-h-0 flex-col overflow-y-auto p-4" data-demo="model-card">
				<div class="panel-title mb-3"><b>模型卡</b> MODEL CARD</div>
				<div class="mb-1 text-[16px] font-semibold">{ARCH_NAME[card.arch] ?? card.arch}</div>
				<div class="num mb-3 text-[11px] text-dim">{card.pretrained.startsWith('timm/') ? card.pretrained : `timm/${card.pretrained}`} · ImageNet 预训练 → 微调</div>

				<div class="kpi-label mb-1.5 flex items-center gap-1.5"><Layers size={11} /> 网络结构</div>
				<div class="mb-4 flex items-stretch gap-[3px]">
					<div class="flex flex-col justify-center rounded-sm border border-line bg-black/30 px-1.5 text-center">
						<div class="text-[10px] text-mute">Input</div>
						<div class="num text-[9.5px] text-dim">{card.input_size}²</div>
					</div>
					{#each STAGES[card.arch] ?? [] as s, i (i)}
						<div class="flex flex-1 flex-col justify-center rounded-sm border border-cyan/25 px-1 py-1.5 text-center" style="background: rgba(34,211,238,{0.04 + i * 0.025})">
							<div class="text-[10px] text-ink">{s.name}</div>
							<div class="num text-[9px] leading-tight text-dim">{s.dim}</div>
						</div>
					{/each}
				</div>

				<div class="mb-4 grid grid-cols-3 gap-x-3 gap-y-2.5">
					<div><div class="kpi-label">参数量</div><div class="num text-[15px]">{card.params.toLocaleString()}</div></div>
					<div><div class="kpi-label">权重 fp16</div><div class="num text-[15px]">{card.weights_mb.toFixed(1)} MB</div></div>
					<div><div class="kpi-label">输入</div><div class="num text-[15px]">{card.native_size}→{card.input_size}</div></div>
					<div><div class="kpi-label">训练耗时</div><div class="num text-[15px]">{fmtDur(card.train_time_s)}</div></div>
					<div><div class="kpi-label">最佳 epoch</div><div class="num text-[15px]">{card.best_epoch}/{card.history.length}</div></div>
					<div><div class="kpi-label">kNN@10</div><div class="num text-[15px]">{card.index ? fmtPct(card.index.knn10_acc) : '—'}</div></div>
				</div>

				<div class="kpi-label mb-1.5 flex items-center gap-1.5"><Gauge size={11} /> 推理延迟 (batch 1)</div>
				<div class="mb-4 space-y-1.5">
					{#each [{ k: 'Apple MPS', v: card.latency.mps_ms, c: '#22d3ee' }, { k: 'CPU', v: card.latency.cpu_ms, c: '#64748b' }] as row (row.k)}
						<div class="flex items-center gap-2 text-[11px]">
							<span class="w-16 text-mute">{row.k}</span>
							<div class="h-2 flex-1 overflow-hidden rounded-full bg-white/5">
								<div class="h-full rounded-full" style="width: {Math.max(2, (row.v / Math.max(card.latency.cpu_ms, card.latency.mps_ms)) * 100)}%; background: {row.c}; box-shadow: 0 0 8px {row.c}"></div>
							</div>
							<span class="num w-16 text-right text-ink">{row.v.toFixed(1)} ms</span>
						</div>
					{/each}
					<div class="num text-right text-[10.5px] text-teal">MPS 加速 ×{(card.latency.cpu_ms / Math.max(card.latency.mps_ms, 0.01)).toFixed(1)}</div>
				</div>

				<div class="kpi-label mb-1.5 flex items-center gap-1.5"><Database size={11} /> 数据集</div>
				<div class="mb-1 text-[12px] text-ink">{card.dataset.name}</div>
				<div class="mb-2 text-[10.5px] leading-snug text-dim">{card.dataset.source} · {card.dataset.license}</div>
				<div class="mb-2 grid grid-cols-3 gap-1 text-center num text-[11px]">
					<div class="rounded-sm bg-white/5 py-1"><span class="text-dim">train</span> {card.dataset.train.toLocaleString()}</div>
					<div class="rounded-sm bg-white/5 py-1"><span class="text-dim">val</span> {card.dataset.val.toLocaleString()}</div>
					<div class="rounded-sm bg-white/5 py-1"><span class="text-dim">test</span> {card.dataset.test.toLocaleString()}</div>
				</div>
				<div class="mb-4 flex h-2 overflow-hidden rounded-full" title="训练集类别分布">
					{#each card.dataset.train_class_counts as c, i (i)}
						<div style="flex: {c}; background: {CLASS_PALETTE[i % CLASS_PALETTE.length]}" title="{names[i]} {c}"></div>
					{/each}
				</div>

				<div class="kpi-label mb-1.5 flex items-center gap-1.5"><Cpu size={11} /> 训练配置</div>
				<dl class="grid grid-cols-[72px_minmax(0,1fr)] gap-x-2 gap-y-1 text-[11px]">
					{#each Object.entries(card.train_config) as [k, v] (k)}
						<dt class="text-dim">{k}</dt>
						<dd class="num truncate text-mute" title={String(v)}>{v}</dd>
					{/each}
				</dl>
			</section>

			<!-- curves + per class -->
			<section class="flex min-h-0 flex-col gap-3">
				<div class="panel p-4" data-demo="training-curves">
					<div class="mb-2 flex items-center">
						<div class="panel-title"><b>训练曲线</b> TRAINING CURVES</div>
						<div class="seg ml-auto">
							<button aria-pressed={curveMode === 'acc'} onclick={() => (curveMode = 'acc')} data-demo="curve-acc">Acc / AUC</button>
							<button aria-pressed={curveMode === 'loss'} onclick={() => (curveMode = 'loss')} data-demo="curve-loss">Loss</button>
						</div>
					</div>
					{#key card.task + curveMode}
						{#if curveMode === 'acc'}
							<LineChart
								height={210}
								marker={card.best_epoch}
								markerLabel="best"
								yDomain={[Math.floor(Math.min(...card.history.flatMap((h) => [h.train_acc, h.val_acc, h.val_auc])) * 20) / 20, 1]}
								yFormat={(v) => v.toFixed(2)}
								series={[
									{ name: '训练 Acc', color: '#64748b', values: card.history.map((h) => [h.epoch, h.train_acc]), dashed: true },
									{ name: '验证 Acc', color: '#22d3ee', values: card.history.map((h) => [h.epoch, h.val_acc]) },
									{ name: '验证 AUC', color: '#2dd4bf', values: card.history.map((h) => [h.epoch, h.val_auc]) }
								]}
							/>
						{:else}
							<LineChart
								height={210}
								marker={card.best_epoch}
								yFormat={(v) => v.toFixed(2)}
								series={[
									{ name: '训练 Loss', color: '#f59e0b', values: card.history.map((h) => [h.epoch, h.train_loss]), dashed: true },
									{ name: '验证 Loss', color: '#f472b6', values: card.history.map((h) => [h.epoch, h.val_loss]) }
								]}
							/>
						{/if}
					{/key}
				</div>
				<div class="panel flex min-h-0 flex-1 flex-col p-4" data-demo="per-class">
					<div class="mb-2 flex items-center">
						<div class="panel-title"><b>分类指标</b> PER-CLASS · TEST</div>
						<div class="ml-auto num text-[11px] text-mute">macro F1 <span class="text-ink">{card.test.f1_macro.toFixed(3)}</span></div>
					</div>
					<div class="min-h-0 flex-1 overflow-y-auto">
						<table class="table-hud text-[12px] whitespace-nowrap">
							<thead><tr><th>类别</th><th class="text-right">Precision</th><th class="text-right">Recall</th><th class="text-right">F1</th><th class="text-right">AUC</th><th class="text-right">样本</th></tr></thead>
							<tbody>
								{#each card.test.per_class as pc, i (pc.label)}
									<tr>
										<td>
											<span class="mr-1.5 inline-block h-2 w-2 rounded-full" style="background: {CLASS_PALETTE[i % CLASS_PALETTE.length]}"></span>
											{names[i]} {#if card.classes.length <= 4}<span class="text-[10.5px] text-dim">{card.classes[i]?.en}</span>{/if}
											{#if card.severity[pc.label] && card.severity[pc.label] !== 'normal'}<span class="ml-1 text-[10px]" style="color: {SEVERITY_COLOR[card.severity[pc.label]]}">●</span>{/if}
										</td>
										{#each [pc.precision, pc.recall, pc.f1] as v, k (k)}
											<td class="num text-right">
												<span class="relative">
													<span class={v < 0.85 ? 'text-amber' : 'text-ink'}>{v.toFixed(3)}</span>
												</span>
											</td>
										{/each}
										<td class="num text-right text-mute">{card.test.roc[i]?.auc.toFixed(3) ?? '—'}</td>
										<td class="num text-right text-dim">{pc.support}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				</div>
			</section>

			<!-- confusion + roc -->
			<section class="flex min-h-0 flex-col gap-3">
				<div class="panel flex min-h-0 flex-1 flex-col p-4">
					<div class="mb-2 flex items-center">
						<div class="panel-title"><b>混淆矩阵</b> CONFUSION · n={card.dataset.test.toLocaleString()}</div>
						<div class="seg ml-auto">
							<button aria-pressed={normalize} onclick={() => (normalize = true)} data-demo="cm-norm">%</button>
							<button aria-pressed={!normalize} onclick={() => (normalize = false)} data-demo="cm-count">例数</button>
						</div>
					</div>
					<div class="grid min-h-0 flex-1 place-items-center overflow-hidden" bind:clientWidth={cmW} bind:clientHeight={cmH}>
						{#key card.task}<ConfusionMatrix matrix={card.test.confusion} labels={names} {normalize} fit={[cmW, cmH]} />{/key}
					</div>
				</div>
				<div class="panel shrink-0 p-4">
					<div class="mb-2 flex items-center">
						<div class="panel-title"><b>ROC 曲线</b> ONE-VS-REST</div>
						<div class="ml-auto num text-[11px] text-mute">macro AUC <span class="glow-text text-cyan">{card.test.auc_macro.toFixed(4)}</span></div>
					</div>
					{#key card.task}<RocChart curves={card.test.roc} colors={CLASS_PALETTE} {names} size={236} />{/key}
				</div>
			</section>
		</div>

		<div class="flex shrink-0 items-center gap-4 px-1 text-[10.5px] text-dim">
			<span>共 {models.length} 个模型 · 训练总耗时 <span class="num text-mute">{fmtDur(totalTrain)}</span> · 权重合计 <span class="num text-mute">{totalMb.toFixed(1)} MB</span> (fp16 safetensors)</span>
			<span class="flex items-center gap-1"><Timer size={11} /> 复现：<code class="num text-mute">cd backend && uv run scripts/train.py --task {card.task}</code></span>
			<span class="ml-auto flex items-center gap-1">固定随机种子 42 <ArrowRight size={11} /> 结果可复现</span>
		</div>
	</div>
{/if}
