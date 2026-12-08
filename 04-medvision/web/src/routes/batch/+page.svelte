<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { Play, Upload, CheckCheck, Eraser, LoaderCircle, Funnel, ExternalLink, Zap, TriangleExclamationPoint, CircleCheck, CircleX } from '@lucide/svelte';
	import { api, streamSSE } from '#lib/api.ts';
	import { app, TASK_SHORT, FLAG_ZH, SEVERITY_COLOR, fmtPct } from '#lib/state.svelte.ts';
	import type { BatchRow, TaskKey } from '#lib/types.ts';

	type ItemState = 'queued' | 'running' | 'done' | 'error';
	interface Item {
		id: string;
		thumb: string;
		state: ItemState;
		row: BatchRow | null;
		error?: string;
	}

	let picked = $state<Set<string>>(new Set());
	let pickFilter = $state<'all' | TaskKey>('all');
	let taskMode = $state<'auto' | TaskKey>('auto');
	let files = $state<File[]>([]);
	let dragOver = $state(false);
	let fileInput: HTMLInputElement;

	let batchId = $state<string | null>(null);
	let batchCreated = $state('');
	let items = $state<Item[]>([]);
	let running = $state(false);
	let startedAt = $state(0);
	let elapsed = $state(0);
	let totalMs = $state<number | null>(null);
	let starting = $state(false);

	// result filters
	let fModality = $state<'all' | TaskKey>('all');
	let fClass = $state('all');
	let fFlag = $state<'all' | 'critical' | 'warning' | 'normal'>('all');
	let fConf = $state(0);
	let fMismatch = $state(false);

	const pool = $derived(app.samples.filter((s) => pickFilter === 'all' || s.task === pickFilter));
	const done = $derived(items.filter((i) => i.state === 'done' || i.state === 'error').length);
	const rows = $derived(items.filter((i) => i.row && i.state === 'done').map((i) => i.row as BatchRow));
	const stats = $derived({
		critical: rows.filter((r) => r.flag === 'critical').length,
		warning: rows.filter((r) => r.flag === 'warning').length,
		normal: rows.filter((r) => r.flag === 'normal').length,
		withGt: rows.filter((r) => r.ground_truth).length,
		correct: rows.filter((r) => r.ground_truth && r.top?.key === r.ground_truth).length,
		avgLatency: rows.length ? rows.reduce((a, r) => a + (r.latency_ms ?? 0), 0) / rows.length : 0,
		byTask: (['pneumonia', 'brain', 'derma', 'blood'] as TaskKey[]).map((t) => ({ t, n: rows.filter((r) => r.task === t).length }))
	});
	const classOptions = $derived.by(() => {
		const seen = new Map<string, string>();
		for (const r of rows) if (r.top && (fModality === 'all' || r.task === fModality)) seen.set(r.top.key, r.top.zh);
		return [...seen.entries()];
	});
	const filtered = $derived(
		rows.filter(
			(r) =>
				(fModality === 'all' || r.task === fModality) &&
				(fClass === 'all' || r.top?.key === fClass) &&
				(fFlag === 'all' || r.flag === fFlag) &&
				(r.top?.prob ?? 0) >= fConf &&
				(!fMismatch || (r.ground_truth && r.top?.key !== r.ground_truth))
		)
	);
	const gtZh = (r: BatchRow) => {
		if (!r.ground_truth || !r.task) return null;
		return app.taskMap[r.task]?.classes.find((c) => c.key === r.ground_truth)?.zh ?? r.ground_truth;
	};

	onMount(() => {
		const timer = setInterval(() => {
			if (running) elapsed = performance.now() - startedAt;
		}, 100);
		(async () => {
			try {
				const list = await api.batches();
				if (list.length && !batchId) await loadBatch(list[0].id);
			} catch {
				/* no history */
			}
		})();
		return () => clearInterval(timer);
	});

	async function loadBatch(id: string) {
		const b = await api.batch(id);
		batchId = b.id;
		batchCreated = b.created_at;
		items = b.items.map((r) => ({ id: r.id, thumb: r.thumb_url, state: r.status === 'pending' ? 'queued' : 'done', row: r }));
		if (b.status !== 'done') follow(b.id);
	}

	function toggle(id: string) {
		const next = new Set(picked);
		if (next.has(id)) next.delete(id);
		else next.add(id);
		picked = next;
	}
	function selectAll() {
		picked = new Set([...picked, ...pool.map((s) => s.id)]);
	}
	function selectHard() {
		picked = new Set(app.samples.filter((s) => s.difficulty === '疑难' || s.severity === 'critical').map((s) => s.id));
	}

	async function start() {
		if (!picked.size && !files.length) return;
		starting = true;
		try {
			const res = files.length ? await api.batchUpload(files, taskMode) : await api.batchFromSamples([...picked], taskMode);
			batchId = res.batch_id;
			batchCreated = new Date(Date.now() + 8 * 3600_000).toISOString().replace('Z', '+08:00'); // CST, like the server
			items = res.study_ids.map((id) => ({ id, thumb: `/api/studies/${id}/thumb.png`, state: 'queued', row: null }));
			fModality = 'all';
			fClass = 'all';
			fFlag = 'all';
			fMismatch = false;
			fConf = 0;
			files = [];
			app.toast('info', `批次 ${res.batch_id} 已入队 · ${res.study_ids.length} 张影像`);
			follow(res.batch_id);
		} catch (e) {
			app.error(e);
		} finally {
			starting = false;
		}
	}

	async function follow(id: string) {
		running = true;
		startedAt = performance.now();
		elapsed = 0;
		totalMs = null;
		try {
			const events = await streamSSE<Record<string, unknown>>(`/api/batch/${id}/events`);
			for await (const ev of events) {
				if (batchId !== id) break;
				const idx = ev.index as number;
				if (ev.type === 'item_start' && items[idx]) items[idx].state = 'running';
				else if (ev.type === 'item_done' && items[idx]) {
					items[idx].state = 'done';
					items[idx].row = ev.study as BatchRow;
				} else if (ev.type === 'item_error' && items[idx]) {
					items[idx].state = 'error';
					items[idx].error = ev.message as string;
				} else if (ev.type === 'done') {
					totalMs = ev.ms as number;
				}
			}
			if (batchId === id) {
				const crit = items.filter((i) => i.row?.flag === 'critical').length;
				app.toast(crit ? 'warn' : 'ok', `批次 ${id} 完成 · ${items.length} 张${crit ? ` · ${crit} 例重要发现` : ''}`, 5000);
				app.refreshStudies();
			}
		} catch (e) {
			app.error(e);
		} finally {
			if (batchId === id) running = false;
		}
	}

	function onFiles(list: FileList | null) {
		if (!list?.length) return;
		files = Array.from(list)
			.filter((f) => /image|dicom|octet/.test(f.type) || /\.(png|jpe?g|tiff?|bmp|webp)$/i.test(f.name))
			.slice(0, 64);
		if (files.length) picked = new Set();
	}

	async function openRow(id: string) {
		await app.select(id);
		goto('/');
	}

	const pct = $derived(items.length ? done / items.length : 0);
	const throughput = $derived(done && (totalMs ?? elapsed) ? done / ((totalMs ?? elapsed) / 1000) : 0);
	const filters: ('all' | TaskKey)[] = ['all', 'pneumonia', 'brain', 'derma', 'blood'];
</script>

<div class="grid h-full grid-cols-[440px_minmax(0,1fr)] gap-3">
	<!-- picker -->
	<section class="panel flex min-h-0 flex-col">
		<div class="border-b border-line px-4 py-2.5">
			<div class="panel-title"><b>批量分析</b> BATCH QUEUE</div>
		</div>
		<div class="flex flex-wrap items-center gap-1 px-3 pt-3 pb-2">
			{#each filters as f (f)}
				<button class="chip transition-colors {pickFilter === f ? 'border-cyan/50 text-cyan' : 'hover:text-ink'}" onclick={() => (pickFilter = f)} data-demo="pick-filter-{f}">
					{f === 'all' ? '全部' : TASK_SHORT[f]}
				</button>
			{/each}
			<div class="ml-auto flex gap-1">
				<button class="btn btn-ghost !h-6 !px-1.5 text-[11px]" onclick={selectAll} data-demo="select-all"><CheckCheck size={12} /> 全选</button>
				<button class="btn btn-ghost !h-6 !px-1.5 text-[11px]" onclick={selectHard} data-demo="select-hard"><TriangleExclamationPoint size={12} /> 疑难+危急</button>
				<button class="btn btn-ghost !h-6 !px-1.5 text-[11px]" onclick={() => (picked = new Set())} data-demo="select-none"><Eraser size={12} /></button>
			</div>
		</div>
		<div class="min-h-0 flex-1 overflow-y-auto px-3">
			<div class="grid grid-cols-5 gap-1.5 pb-2">
				{#each pool as s (s.id)}
					<button
						class="group relative aspect-square overflow-hidden rounded-sm border transition-all {picked.has(s.id) ? 'border-cyan shadow-[0_0_12px_-2px_#22d3ee]' : 'border-line hover:border-line-strong'}"
						onclick={() => toggle(s.id)}
						title="{s.id} · {s.label_zh}"
						data-demo="pick-{s.id}"
					>
						<img src={s.url} alt={s.id} class="h-full w-full object-cover transition {picked.has(s.id) ? '' : 'opacity-70 group-hover:opacity-100'}" loading="lazy" />
						<span class="absolute top-0.5 left-0.5 grid h-3.5 w-3.5 place-items-center rounded-[3px] border text-[9px] {picked.has(s.id) ? 'border-cyan bg-cyan text-void' : 'border-white/40 bg-black/50'}">{picked.has(s.id) ? '✓' : ''}</span>
						<span class="absolute right-0 bottom-0 left-0 truncate bg-gradient-to-t from-black/90 to-transparent px-1 pt-2 text-[9px] text-mute">{TASK_SHORT[s.task]}</span>
						{#if s.difficulty === '疑难'}<span class="absolute top-0.5 right-0.5 rounded-sm bg-amber/80 px-0.5 text-[8.5px] text-void">疑难</span>{/if}
					</button>
				{/each}
			</div>
		</div>
		<div class="border-t border-line p-3">
			<button
				class="mb-2.5 flex w-full items-center gap-3 rounded-md border border-dashed px-3 py-2 text-left transition-all {dragOver ? 'border-cyan bg-cyan/10' : 'border-line-strong/60 hover:border-cyan/60'}"
				ondragover={(e) => {
					e.preventDefault();
					dragOver = true;
				}}
				ondragleave={() => (dragOver = false)}
				ondrop={(e) => {
					e.preventDefault();
					dragOver = false;
					onFiles(e.dataTransfer?.files ?? null);
				}}
				onclick={() => fileInput.click()}
				data-demo="batch-dropzone"
			>
				<Upload size={16} class="text-cyan" />
				<div class="leading-tight">
					<div class="text-[12px]">{files.length ? `已选择 ${files.length} 个本地文件` : '或拖入多张本地影像（≤64）'}</div>
					<div class="text-[10.5px] text-dim">{files.length ? files.map((f) => f.name).slice(0, 3).join(', ') + (files.length > 3 ? ' …' : '') : 'PNG / JPG / TIFF'}</div>
				</div>
				{#if files.length}<span class="ml-auto text-[11px] text-dim underline" role="presentation" onclick={(e) => { e.stopPropagation(); files = []; }}>清除</span>{/if}
			</button>
			<input bind:this={fileInput} type="file" multiple accept="image/*" class="hidden" onchange={(e) => onFiles((e.currentTarget as HTMLInputElement).files)} data-demo="batch-upload-input" />
			<div class="mb-2.5 flex items-center gap-2">
				<span class="text-[11px] text-dim">模态</span>
				<div class="seg">
					<button aria-pressed={taskMode === 'auto'} onclick={() => (taskMode = 'auto')} data-demo="batch-mode-auto">自动识别</button>
					{#each ['pneumonia', 'brain', 'derma', 'blood'] as const as t (t)}
						<button aria-pressed={taskMode === t} onclick={() => (taskMode = t)}>{TASK_SHORT[t]}</button>
					{/each}
				</div>
			</div>
			<button class="btn btn-primary h-10 w-full justify-center text-[13.5px]" disabled={(!picked.size && !files.length) || starting || running} onclick={start} data-demo="batch-start">
				{#if starting || running}<LoaderCircle size={16} class="animate-spin" /> 处理中…{:else}<Play size={15} /> 开始批量分析 · <span class="num">{files.length || picked.size}</span> 张{/if}
			</button>
		</div>
	</section>

	<!-- progress + results -->
	<section class="flex min-h-0 flex-col gap-3">
		<div class="panel shrink-0 p-4" data-demo="batch-progress" data-state={running ? 'running' : items.length ? 'done' : 'idle'}>
			<div class="mb-3 flex items-center gap-3">
				<div class="panel-title"><b>处理进度</b> {batchId ?? '—'}</div>
				{#if batchId}
					<span class="chip {running ? 'text-cyan' : 'text-ok'}">{#if running}<span class="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan"></span> 运行中{:else}<CircleCheck size={11} /> 已完成{/if}</span>
					<span class="num text-[11px] text-dim">{batchCreated.slice(0, 16).replace('T', ' ')}</span>
				{/if}
				<div class="num ml-auto flex items-center gap-5 text-[11px] text-mute">
					<span>进度 <b class="text-[15px] text-ink">{done}</b>/<span>{items.length}</span></span>
					<span><Zap size={11} class="inline text-cyan" /> <b class="text-ink">{throughput.toFixed(1)}</b> 张/秒</span>
					<span>平均推理 <b class="text-ink">{stats.avgLatency.toFixed(0)}</b> ms</span>
					<span>耗时 <b class="text-ink">{((totalMs ?? elapsed) / 1000).toFixed(1)}</b> s</span>
				</div>
			</div>
			<div class="relative mb-3 h-2 overflow-hidden rounded-full bg-white/5">
				<div class="h-full rounded-full bg-gradient-to-r from-teal to-cyan shadow-[0_0_12px_#22d3ee] transition-[width] duration-300" style="width: {pct * 100}%"></div>
				{#if running}<div class="absolute inset-0 animate-[sweep_1.6s_linear_infinite] bg-gradient-to-r from-transparent via-white/25 to-transparent"></div>{/if}
			</div>
			<div class="flex min-h-[58px] flex-wrap gap-1" data-demo="batch-queue">
				{#each items as it, i (it.id)}
					<div
						class="relative h-[52px] w-[52px] overflow-hidden rounded-sm border transition-all duration-300
						{it.state === 'running' ? 'scale-110 border-cyan shadow-[0_0_14px_#22d3ee]' : it.state === 'done' ? (it.row?.flag === 'critical' ? 'border-crit/70' : it.row?.flag === 'warning' ? 'border-amber/60' : 'border-ok/40') : it.state === 'error' ? 'border-crit' : 'border-line opacity-40'}"
						title="{it.id} {it.row?.top?.zh ?? ''}"
					>
						<img src={it.thumb} alt="" class="h-full w-full object-cover {it.state === 'queued' ? 'grayscale' : ''}" />
						{#if it.state === 'running'}
							<div class="absolute inset-x-0 h-[2px] animate-[scan_0.9s_linear_infinite] bg-cyan shadow-[0_0_8px_#22d3ee]"></div>
						{:else if it.state === 'done' && it.row?.flag && it.row.flag !== 'normal'}
							<span class="absolute top-0.5 right-0.5 h-2 w-2 rounded-full" style="background: {SEVERITY_COLOR[it.row.flag]}; box-shadow: 0 0 6px {SEVERITY_COLOR[it.row.flag]}"></span>
						{:else if it.state === 'error'}
							<CircleX size={14} class="absolute top-0.5 right-0.5 text-crit" />
						{/if}
						<span class="num absolute bottom-0 left-0.5 text-[8.5px] text-white/70">{i + 1}</span>
					</div>
				{/each}
				{#if !items.length}
					<div class="grid w-full place-items-center text-[12px] text-dim">从左侧选择样例或拖入本地影像，开始批量分析</div>
				{/if}
			</div>
			{#if rows.length}
				<div class="mt-3 grid grid-cols-[repeat(4,minmax(0,1fr))_minmax(0,2fr)] gap-3 border-t border-line pt-3">
					<div><div class="kpi-label">重要发现</div><div class="num text-[20px] text-crit">{stats.critical}</div></div>
					<div><div class="kpi-label">需关注</div><div class="num text-[20px] text-amber">{stats.warning}</div></div>
					<div><div class="kpi-label">未见异常</div><div class="num text-[20px] text-ok">{stats.normal}</div></div>
					<div><div class="kpi-label">标注一致率</div><div class="num text-[20px] text-ink">{stats.withGt ? fmtPct(stats.correct / stats.withGt, 0) : '—'} <span class="text-[11px] text-dim">{stats.correct}/{stats.withGt}</span></div></div>
					<div>
						<div class="kpi-label mb-1">模态分布（自动路由）</div>
						<div class="flex h-5 overflow-hidden rounded-sm">
							{#each stats.byTask.filter((b) => b.n) as b, i (b.t)}
								<div class="grid place-items-center text-[10px] text-void" style="flex: {b.n}; background: {['#22d3ee', '#a78bfa', '#f472b6', '#f59e0b'][['pneumonia', 'brain', 'derma', 'blood'].indexOf(b.t)]}; opacity: {0.85 - i * 0.04}">
									{TASK_SHORT[b.t]} {b.n}
								</div>
							{/each}
						</div>
					</div>
				</div>
			{/if}
		</div>

		<div class="panel flex min-h-0 flex-1 flex-col" data-demo="batch-results">
			<div class="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
				<div class="panel-title mr-2"><b>结果</b> RESULTS</div>
				<Funnel size={13} class="text-dim" />
				<select class="field !w-28 !py-1 text-[12px]" bind:value={fModality} onchange={() => (fClass = 'all')} data-demo="f-modality">
					<option value="all">全部模态</option>
					{#each ['pneumonia', 'brain', 'derma', 'blood'] as const as t (t)}<option value={t}>{TASK_SHORT[t]}</option>{/each}
				</select>
				<select class="field !w-32 !py-1 text-[12px]" bind:value={fClass} data-demo="f-class">
					<option value="all">全部判读</option>
					{#each classOptions as [k, zh] (k)}<option value={k}>{zh}</option>{/each}
				</select>
				<div class="seg">
					{#each [['all', '全部'], ['critical', '重要'], ['warning', '关注'], ['normal', '正常']] as [k, l] (k)}
						<button aria-pressed={fFlag === k} onclick={() => (fFlag = k as typeof fFlag)} data-demo="f-flag-{k}">{l}</button>
					{/each}
				</div>
				<label class="flex items-center gap-2 text-[11.5px] text-mute">
					置信度 ≥ <span class="num w-8 text-ink">{Math.round(fConf * 100)}%</span>
					<input type="range" min="0" max="0.99" step="0.01" bind:value={fConf} class="w-24 accent-cyan" data-demo="f-conf" />
				</label>
				<label class="flex cursor-pointer items-center gap-1.5 text-[11.5px] text-mute">
					<input type="checkbox" bind:checked={fMismatch} class="accent-amber" data-demo="f-mismatch" /> 仅与标注不符
				</label>
				<span class="num ml-auto text-[11px] text-dim">{filtered.length}/{rows.length}</span>
			</div>
			<div class="min-h-0 flex-1 overflow-y-auto">
				<table class="table-hud text-[12px] whitespace-nowrap">
					<thead>
						<tr><th></th><th>检查号</th><th>模态</th><th>AI 判读</th><th>概率</th><th>标记</th><th>置信</th><th>标注</th><th>Grad-CAM 区域</th><th class="text-right">推理</th><th></th></tr>
					</thead>
					<tbody>
						{#each filtered as r (r.id)}
							{@const gt = gtZh(r)}
							{@const mismatch = r.ground_truth && r.top?.key !== r.ground_truth}
							<tr class="cursor-pointer animate-rise" onclick={() => openRow(r.id)} data-demo="result-{r.id}">
								<td class="w-10 !py-1"><img src={r.thumb_url} alt="" class="h-8 w-8 max-w-none rounded-sm object-cover" /></td>
								<td class="num text-cyan">{r.id}</td>
								<td>{r.task ? TASK_SHORT[r.task] : '—'} <span class="num text-[10px] text-dim">{r.router_conf != null ? fmtPct(r.router_conf, 0) : ''}</span></td>
								<td><span class="sev-{r.top?.severity}">{r.top?.zh}</span></td>
								<td>
									<div class="flex items-center gap-2">
										<div class="h-1.5 w-20 overflow-hidden rounded-full bg-white/5"><div class="h-full rounded-full" style="width: {(r.top?.prob ?? 0) * 100}%; background: {SEVERITY_COLOR[r.top?.severity ?? 'normal']}"></div></div>
										<span class="num w-11 text-right">{fmtPct(r.top?.prob ?? 0)}</span>
									</div>
								</td>
								<td>{#if r.flag}<span class="sev-{r.flag} text-[11.5px]">{FLAG_ZH[r.flag]}</span>{/if}</td>
								<td class={r.confidence_level === '低' ? 'text-amber' : 'text-mute'}>{r.confidence_level ?? '—'}</td>
								<td>
									{#if gt}<span class={mismatch ? 'text-amber' : 'text-dim'}>{mismatch ? '≠ ' : '✓ '}{gt}</span>{:else}<span class="text-dim">—</span>{/if}
								</td>
								<td class="max-w-[200px] truncate text-[11px] text-dim" title={r.region}>{r.region ?? ''}</td>
								<td class="num text-right text-mute">{r.latency_ms?.toFixed(0)} ms</td>
								<td class="text-dim"><ExternalLink size={12} /></td>
							</tr>
						{/each}
					</tbody>
				</table>
				{#if rows.length && !filtered.length}<div class="py-10 text-center text-dim">无匹配结果 — 调整筛选条件</div>{/if}
			</div>
		</div>
	</section>
</div>
