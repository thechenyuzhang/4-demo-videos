<script lang="ts">
	import { Upload, LoaderCircle } from '@lucide/svelte';
	import { app, TASK_SHORT, FLAG_ZH, fmtTime } from '#lib/state.svelte.ts';
	import type { TaskKey } from '#lib/types.ts';

	interface Props {
		onOpened?: () => void;
	}
	let { onOpened }: Props = $props();

	let tab = $state<'samples' | 'studies'>('samples');
	let filter = $state<'all' | TaskKey>('all');
	let dragOver = $state(false);
	let fileInput: HTMLInputElement;

	const samples = $derived(app.samples.filter((s) => filter === 'all' || s.task === filter));
	const studies = $derived(app.studies.filter((s) => filter === 'all' || s.task === filter));
	const filters: ('all' | TaskKey)[] = ['all', 'pneumonia', 'brain', 'derma', 'blood'];

	async function open(id: string) {
		const st = await app.openSample(id);
		if (st) onOpened?.();
	}

	async function onFiles(files: FileList | null) {
		if (!files?.length) return;
		for (const f of Array.from(files).slice(0, 1)) {
			const st = await app.upload(f);
			if (st) onOpened?.();
		}
	}
</script>

<div class="flex h-full flex-col">
	<div class="flex items-center justify-between px-3 pt-3 pb-2">
		<div class="seg">
			<button aria-pressed={tab === 'samples'} onclick={() => (tab = 'samples')} data-demo="tab-samples">样例库</button>
			<button aria-pressed={tab === 'studies'} onclick={() => (tab = 'studies')} data-demo="tab-studies"
				>检查列表 <span class="num text-dim">{app.studies.length}</span></button
			>
		</div>
	</div>
	<div class="flex flex-wrap gap-1 px-3 pb-2">
		{#each filters as f (f)}
			<button
				class="chip transition-colors {filter === f ? 'border-cyan/50 text-cyan' : 'hover:text-ink'}"
				onclick={() => (filter = f)}
				data-demo="filter-{f}">{f === 'all' ? '全部' : TASK_SHORT[f]}</button
			>
		{/each}
	</div>

	<!-- drop zone -->
	<button
		class="mx-3 mb-2 flex items-center gap-3 rounded-md border border-dashed px-3 py-2.5 text-left transition-all
			{dragOver ? 'border-cyan bg-cyan/10 shadow-[0_0_20px_-6px_#22d3ee]' : 'border-line-strong/60 hover:border-cyan/60 hover:bg-cyan/5'}"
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
		data-demo="dropzone"
	>
		{#if app.uploading}
			<LoaderCircle size={18} class="animate-spin text-cyan" />
		{:else}
			<Upload size={18} class="text-cyan" strokeWidth={1.6} />
		{/if}
		<div class="leading-tight">
			<div class="text-[12.5px]">拖拽影像到此处上传</div>
			<div class="text-[10.5px] text-dim">PNG / JPG / TIFF · 自动识别模态</div>
		</div>
	</button>
	<input
		bind:this={fileInput}
		type="file"
		accept="image/*,.tif,.tiff"
		class="hidden"
		onchange={(e) => onFiles((e.currentTarget as HTMLInputElement).files)}
		data-demo="upload-input"
	/>

	<div class="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
		{#if tab === 'samples'}
			<div class="grid grid-cols-3 gap-1.5">
				{#each samples as s (s.id)}
					<button
						class="group relative aspect-square overflow-hidden rounded-[3px] border bg-black transition-all
							{app.current?.sample_id === s.id ? 'border-cyan shadow-[0_0_14px_-4px_#22d3ee]' : 'border-line hover:border-cyan/50'}"
						onclick={() => open(s.id)}
						title="{s.task_title} · 金标准：{s.label_zh}"
						data-demo="sample-{s.id}"
					>
						<img src={s.url} alt={s.label_zh} class="h-full w-full object-cover opacity-90 transition group-hover:scale-105 group-hover:opacity-100" loading="lazy" />
						<div class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent px-1 pt-3 pb-0.5 text-left">
							<div class="truncate text-[10px] leading-tight sev-{s.severity}">{s.label_zh}</div>
						</div>
						<span class="num absolute top-0.5 left-1 text-[8.5px] text-white/70">{s.modality}</span>
						{#if s.difficulty === '疑难'}
							<span class="absolute top-0.5 right-0.5 rounded-sm bg-amber/85 px-1 text-[9px] text-black">疑难</span>
						{/if}
						{#if app.opening === s.id}
							<div class="absolute inset-0 grid place-items-center bg-black/60"><LoaderCircle size={18} class="animate-spin text-cyan" /></div>
						{/if}
					</button>
				{/each}
			</div>
		{:else}
			<div class="flex flex-col gap-1">
				{#each studies as st (st.id)}
					<button
						class="flex items-center gap-2.5 rounded-[3px] border p-1.5 text-left transition-colors
							{app.currentId === st.id ? 'border-cyan/60 bg-cyan/8' : 'border-transparent hover:border-line hover:bg-white/[0.02]'}"
						onclick={() => {
							app.select(st.id);
							onOpened?.();
						}}
						data-demo="study-{st.id}"
					>
						<img src={st.thumb_url} alt="" class="h-11 w-11 rounded-sm bg-black object-cover" />
						<div class="min-w-0 flex-1 leading-tight">
							<div class="flex items-center gap-1.5">
								<span class="num text-[11.5px] text-ink">{st.id}</span>
								{#if st.flag && st.flag !== 'normal'}<span class="h-1.5 w-1.5 rounded-full {st.flag === 'critical' ? 'bg-crit' : 'bg-amber'}"></span>{/if}
								<span class="ml-auto num text-[10px] text-dim">{fmtTime(st.created_at)}</span>
							</div>
							<div class="truncate text-[11px] text-mute">
								{st.analysis ? `${TASK_SHORT[st.analysis.task]} · ${st.analysis.top.zh} ${(st.analysis.top.prob * 100).toFixed(0)}%` : '待分析'}
							</div>
							<div class="text-[10px] text-dim">{st.status_zh}{st.flag ? ` · ${FLAG_ZH[st.flag]}` : ''}</div>
						</div>
					</button>
				{/each}
			</div>
		{/if}
	</div>
</div>
