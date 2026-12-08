<script lang="ts">
	import { goto } from '$app/navigation';
	import { Crosshair, Maximize2, GitCompare, X, ScanEye } from '@lucide/svelte';
	import UmapScatter from '#lib/components/UmapScatter.svelte';
	import { api } from '#lib/api.ts';
	import { app, CLASS_PALETTE, TASK_SHORT, fmtPct } from '#lib/state.svelte.ts';
	import type { EmbeddingPayload, TaskKey } from '#lib/types.ts';

	const st = $derived(app.current);
	const a = $derived(st?.analysis ?? null);
	let task = $state<TaskKey>('pneumonia');
	let data = $state<EmbeddingPayload | null>(null);
	let loading = $state(false);
	let hidden = $state(new Set<number>());
	let showErrors = $state(true);
	let highlight = $state<number | null>(null);
	let selected = $state<number | null>(null);
	let compare = $state<number | null>(null);
	let scatter = $state<ReturnType<typeof UmapScatter>>();
	let initialised = false;

	$effect(() => {
		if (!initialised && app.ready) {
			initialised = true;
			if (a) task = a.task;
		}
	});

	$effect(() => {
		const k = task;
		loading = true;
		selected = null;
		hidden = new Set();
		api
			.embedding(k)
			.then((d) => (data = d))
			.catch((e) => app.error(e))
			.finally(() => (loading = false));
	});

	const sameTask = $derived(!!a && a.task === task && !!a.projection);
	const current = $derived(
		sameTask && a && st ? { xy: a.projection as [number, number], neighbors: a.neighbors, label: `${st.id} · ${a.top.zh}` } : null
	);
	const counts = $derived.by(() => {
		const c = new Map<number, number>();
		for (const p of data?.points ?? []) c.set(p[2], (c.get(p[2]) ?? 0) + 1);
		return c;
	});
	const errors = $derived((data?.points ?? []).filter((p) => p[2] !== p[3]).length);
	const voteTop = $derived.by(() => {
		if (!a) return null;
		const entries = Object.entries(a.neighbor_vote).sort((x, y) => y[1] - x[1]);
		const total = entries.reduce((s, [, v]) => s + v, 0);
		return { entries, total };
	});

	function toggle(i: number) {
		const n = new Set(hidden);
		if (n.has(i)) n.delete(i);
		else n.add(i);
		hidden = n;
	}
	function locate() {
		if (current) scatter?.focus(current.xy[0], current.xy[1], 2.4);
	}
	const caseUrl = (i: number) => `/api/tasks/${task}/cases/${i}.png`;
	const tasks: TaskKey[] = ['pneumonia', 'brain', 'derma', 'blood'];
</script>

<div class="grid h-full grid-cols-[minmax(0,1fr)_400px] gap-3">
	<section class="panel flex min-h-0 flex-col">
		<div class="flex items-center gap-3 border-b border-line px-4 py-2.5">
			<div class="panel-title"><b>特征空间</b> EMBEDDING · UMAP</div>
			<div class="seg ml-3">
				{#each tasks as k (k)}
					<button aria-pressed={task === k} onclick={() => (task = k)} data-demo="embed-task-{k}">{TASK_SHORT[k]}</button>
				{/each}
			</div>
			<div class="ml-auto flex items-center gap-2">
				<label class="flex items-center gap-1.5 text-[11.5px] text-mute">
					<input type="checkbox" bind:checked={showErrors} class="accent-crit" data-demo="toggle-errors" /> 标记误判 <span class="num text-crit">{errors}</span>
				</label>
				<button class="btn" onclick={locate} disabled={!current} data-demo="locate-current"><Crosshair size={14} /> 定位当前检查</button>
				<button class="btn" onclick={() => scatter?.reset()} data-demo="reset-zoom"><Maximize2 size={14} /> 复位</button>
			</div>
		</div>
		<div class="relative min-h-0 flex-1">
			{#if data && !loading}
				<UmapScatter bind:this={scatter} {data} {hidden} {showErrors} {current} {highlight} {selected} onselect={(i) => (selected = i)} />
			{:else}
				<div class="absolute inset-8 skeleton opacity-40"></div>
			{/if}
			{#if data}
				<div class="absolute top-3 left-3 flex max-w-[60%] flex-wrap gap-1.5" data-demo="legend">
					{#each data.classes as c, i (c.key)}
						<button
							class="chip bg-void/80 transition {hidden.has(i) ? 'opacity-35' : 'hover:border-white/30'}"
							onclick={() => toggle(i)}
							data-demo="legend-{c.key}"
						>
							<span class="h-2 w-2 rounded-full" style="background: {CLASS_PALETTE[i % CLASS_PALETTE.length]}"></span>
							<span class="font-sans text-[11.5px] text-ink">{c.zh}</span>
							<span class="text-dim">{counts.get(i) ?? 0}</span>
						</button>
					{/each}
				</div>
				<div class="pointer-events-none absolute bottom-3 left-3 num text-[10.5px] leading-relaxed text-dim">
					<div>{data.meta?.points} 测试集样本 · {data.meta?.dim}-d 倒数第二层特征 · cosine UMAP (n_neighbors 20, min_dist 0.15)</div>
					<div>kNN@10 可分性 <span class="text-cyan">{fmtPct(data.meta?.knn10_acc ?? 0)}</span> · 新影像经 kNN 重心投影到二维布局 · 滚轮缩放 / 拖动平移</div>
				</div>
				{#if !sameTask}
					<div class="absolute top-3 right-3 rounded-md border border-amber/40 bg-void/85 px-3 py-2 text-[11.5px] text-amber">
						{a ? `当前检查属于「${TASK_SHORT[a.task]}」，切换后可查看投影` : '当前检查尚未分析，请先在工作站运行 AI 分析'}
					</div>
				{/if}
			{/if}
		</div>
	</section>

	<section class="panel flex min-h-0 flex-col">
		<div class="panel-title border-b border-line px-4 py-2.5"><b>相似病例检索</b> TOP-K · COSINE</div>
		<div class="min-h-0 flex-1 overflow-y-auto p-4">
			{#if st && a && sameTask}
				<div class="mb-4 flex gap-3 rounded-md border border-cyan/30 bg-cyan/[0.04] p-2.5">
					<img src={st.thumb_url} alt="" class="h-[72px] w-[72px] rounded-sm bg-black object-cover" />
					<div class="min-w-0 flex-1 text-[12px]">
						<div class="flex items-center gap-2"><span class="num text-cyan">{st.id}</span><span class="chip">{a.modality_zh}</span></div>
						<div class="mt-1">AI 判读 <b class="sev-{a.top.severity}">{a.top.zh}</b> <span class="num text-mute">{fmtPct(a.top.prob)}</span></div>
						<div class="num text-[10.5px] text-dim">UMAP 投影 ({a.projection?.[0].toFixed(3)}, {a.projection?.[1].toFixed(3)})</div>
					</div>
				</div>
				{#if voteTop}
					<div class="mb-3">
						<div class="kpi-label mb-1.5">近邻标签分布 · k = {voteTop.total}</div>
						<div class="flex h-2.5 overflow-hidden rounded-full bg-white/5">
							{#each voteTop.entries as [key, v] (key)}
								{@const ci = data?.classes.findIndex((c) => c.key === key) ?? 0}
								<div style="width: {(v / voteTop.total) * 100}%; background: {CLASS_PALETTE[ci % CLASS_PALETTE.length]}" title="{key} {v}"></div>
							{/each}
						</div>
						<div class="mt-1.5 text-[11.5px] text-mute">
							{#each voteTop.entries as [key, v], i (key)}
								{i ? ' · ' : ''}{data?.classes.find((c) => c.key === key)?.zh}
								<span class="num text-ink">{v}</span>
							{/each}
							<span class="ml-1 text-dim">一致率 {fmtPct(a.neighbor_agreement ?? 0, 0)}</span>
						</div>
					</div>
				{/if}
				<div class="flex flex-col gap-1.5" data-demo="neighbors">
					{#each a.neighbors as n (n.case)}
						{@const ci = data?.classes.findIndex((c) => c.key === n.label) ?? 0}
						<button
							class="group flex items-center gap-3 rounded-md border p-1.5 text-left transition-all
								{highlight === n.case ? 'border-cyan/70 bg-cyan/[0.07]' : 'border-line hover:border-cyan/40'}"
							onmouseenter={() => (highlight = n.case)}
							onmouseleave={() => (highlight = null)}
							onclick={() => (compare = n.case)}
							data-demo="neighbor-{n.rank}"
						>
							<span class="num w-5 text-center text-[11px] text-dim">#{n.rank}</span>
							<img src={caseUrl(n.case)} alt="" class="h-14 w-14 rounded-sm bg-black object-cover" loading="lazy" />
							<div class="min-w-0 flex-1">
								<div class="flex items-center gap-1.5 text-[12.5px]">
									<span class="h-2 w-2 rounded-full" style="background: {CLASS_PALETTE[ci % CLASS_PALETTE.length]}"></span>
									<span class="text-ink">{n.label_zh}</span>
									<span class="num text-[10px] text-dim">case #{n.case}</span>
								</div>
								<div class="mt-1.5 flex items-center gap-2">
									<div class="h-1 flex-1 overflow-hidden rounded-full bg-white/5">
										<div class="h-full rounded-full bg-gradient-to-r from-teal to-cyan" style="width: {Math.max(0, n.similarity) * 100}%"></div>
									</div>
									<span class="num text-[11px] text-cyan">{n.similarity.toFixed(3)}</span>
								</div>
							</div>
							<GitCompare size={14} class="text-dim opacity-0 transition group-hover:opacity-100" />
						</button>
					{/each}
				</div>
			{:else}
				<div class="mt-10 text-center text-[12px] text-dim">
					{#if !st}请先在工作站选择影像{:else if !a}当前检查尚未分析{:else}当前检查不属于此模态{/if}
					<div class="mt-3"><button class="btn" onclick={() => goto('/')}><ScanEye size={14} /> 前往工作站</button></div>
				</div>
			{/if}

			{#if selected != null && data}
				{@const p = data.points[selected]}
				<div class="mt-4 rounded-md border border-line p-2.5" data-demo="selected-case">
					<div class="kpi-label mb-2">选中病例 · CASE #{selected}</div>
					<div class="flex gap-3">
						<img src={caseUrl(selected)} alt="" class="h-24 w-24 rounded-sm bg-black object-cover" />
						<div class="text-[12px] leading-relaxed">
							<div>金标准 <b>{data.classes[p[2]].zh}</b></div>
							<div class={p[3] !== p[2] ? 'text-crit' : 'text-mute'}>模型预测 {data.classes[p[3]].zh} · {fmtPct(p[4])}</div>
							{#if sameTask}<button class="btn mt-2 !h-7" onclick={() => (compare = selected)}><GitCompare size={13} /> 与当前对比</button>{/if}
						</div>
					</div>
				</div>
			{/if}
		</div>
	</section>
</div>

{#if compare != null && st && a && data}
	{@const p = data.points[compare]}
	{@const nb = a.neighbors.find((n) => n.case === compare)}
	<div class="fixed inset-0 z-40 grid place-items-center bg-black/70 backdrop-blur-sm" onclick={() => (compare = null)} role="presentation" data-demo="compare-modal">
		<div class="panel w-[980px] p-4" onclick={(e) => e.stopPropagation()} role="presentation">
			<div class="mb-3 flex items-center">
				<div class="panel-title"><b>病例对比</b> SIDE-BY-SIDE</div>
				{#if nb}<span class="ml-3 chip text-cyan">余弦相似度 {nb.similarity.toFixed(3)}</span>{/if}
				<button class="icon-btn ml-auto" onclick={() => (compare = null)} data-demo="compare-close"><X size={16} /></button>
			</div>
			<div class="grid grid-cols-2 gap-4">
				<div>
					<img src={st.image_url} alt="" class="aspect-square w-full rounded-sm border border-cyan/40 bg-black object-contain" />
					<div class="mt-2 text-[12.5px]"><span class="num text-cyan">{st.id}</span> · 当前检查 · AI 判读 <b class="sev-{a.top.severity}">{a.top.zh}</b> {fmtPct(a.top.prob)}</div>
				</div>
				<div>
					<img src={caseUrl(compare)} alt="" class="aspect-square w-full rounded-sm border border-line bg-black object-contain" />
					<div class="mt-2 text-[12.5px]"><span class="num text-mute">case #{compare}</span> · 测试集 · 金标准 <b>{data.classes[p[2]].zh}</b> · 预测 {data.classes[p[3]].zh}</div>
				</div>
			</div>
		</div>
	</div>
{/if}
