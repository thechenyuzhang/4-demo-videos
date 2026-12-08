<script lang="ts">
	import { onMount } from 'svelte';
	import { app, TASK_SHORT, FLAG_ZH } from '#lib/state.svelte.ts';

	let now = $state(new Date());
	onMount(() => {
		const t = setInterval(() => (now = new Date()), 1000);
		return () => clearInterval(t);
	});
	// hospital clock in China Standard Time, matching the worklist timestamps
	const clock = $derived(`${new Date(now.getTime() + 8 * 3600_000).toISOString().slice(0, 19).replace('T', ' ')} CST`);
	const h = $derived(app.health);
	const cur = $derived(app.current);
</script>

<header
	class="relative z-20 flex h-[52px] shrink-0 items-center gap-5 border-b border-line bg-abyss/80 px-4 backdrop-blur"
>
	<a href="/" class="flex items-center gap-3" data-demo="brand">
		<svg viewBox="0 0 40 40" class="h-8 w-8 drop-shadow-[0_0_10px_rgba(34,211,238,0.6)]">
			<path d="M20 3 35 11.5v17L20 37 5 28.5v-17Z" fill="none" stroke="#22D3EE" stroke-width="1.6" />
			<path d="M20 9 30 14.7v10.6L20 31l-10-5.7V14.7Z" fill="rgba(34,211,238,0.08)" stroke="#2DD4BF" stroke-width="0.8" opacity="0.8" />
			<circle cx="20" cy="20" r="5.2" fill="none" stroke="#22D3EE" stroke-width="1.6" />
			<circle cx="20" cy="20" r="1.8" fill="#22D3EE" />
			<path d="M8 20h6M26 20h6" stroke="#22D3EE" stroke-width="1" opacity="0.7" />
		</svg>
		<div class="leading-tight">
			<div class="flex items-baseline gap-2">
				<span class="text-[17px] font-semibold tracking-wide text-ink">智影</span>
				<span class="num text-[13px] font-medium tracking-[0.2em] text-cyan glow-text">MEDVISION</span>
			</div>
			<div class="text-[10.5px] tracking-wider text-dim">AI 医学影像分析智能体 · Vision Agent</div>
		</div>
	</a>

	<div class="h-7 w-px bg-line"></div>

	{#if cur}
		<div class="flex min-w-0 items-center gap-2 text-xs" data-demo="current-study">
			<span class="kpi-label">STUDY</span>
			<span class="num font-medium text-cyan">{cur.id}</span>
			<span class="text-dim">·</span>
			<span class="num text-mute">{cur.patient.id}</span>
			<span class="text-mute">{cur.patient.sex} {cur.patient.age}</span>
			{#if cur.analysis}
				<span class="chip">{cur.analysis.modality} · {TASK_SHORT[cur.analysis.task]}</span>
				<span class="chip sev-{cur.flag}" style="border-color: currentColor">{FLAG_ZH[cur.flag ?? 'normal']}</span>
			{:else}
				<span class="chip">待分析</span>
			{/if}
		</div>
	{/if}

	<div class="ml-auto flex items-center gap-4 text-[11px]">
		<span class="chip border-amber/40 text-amber/90" title="本系统仅用于科研与教学演示">⚠ 仅供科研教学演示，非临床诊断</span>
		<div class="flex items-center gap-1.5" title="PyTorch 推理设备">
			<span class="h-1.5 w-1.5 rounded-full {h ? 'bg-ok shadow-[0_0_8px_#34d399]' : 'bg-crit'}"></span>
			<span class="num text-mute">PyTorch·{(h?.device ?? '—').toUpperCase()}</span>
			<span class="num text-dim">{h?.models.length ?? 0} 模型</span>
		</div>
		<div class="flex items-center gap-1.5" title="本地 Ollama 语言模型" data-demo="ollama-status">
			<span
				class="h-1.5 w-1.5 rounded-full {h?.ollama.ok
					? 'bg-ok shadow-[0_0_8px_#34d399]'
					: 'bg-amber shadow-[0_0_8px_#f59e0b]'}"
			></span>
			<span class="num text-mute">Ollama·{h?.ollama.model ?? '—'}</span>
		</div>
		<span class="num text-dim">{clock}</span>
	</div>
</header>
