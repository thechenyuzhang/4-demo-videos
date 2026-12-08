<script lang="ts">
	import type { ProbItem } from '#lib/types.ts';
	import { SEVERITY_COLOR } from '#lib/state.svelte.ts';
	import { onMount } from 'svelte';

	interface Props {
		probs: ProbItem[];
		top?: string;
		groundTruth?: string | null;
		compact?: boolean;
	}
	let { probs, top, groundTruth = null, compact = false }: Props = $props();

	let mounted = $state(false);
	onMount(() => {
		requestAnimationFrame(() => (mounted = true));
	});
	const sorted = $derived([...probs].sort((a, b) => b.prob - a.prob));
</script>

<div class="flex flex-col {compact ? 'gap-1.5' : 'gap-2'}" data-demo="prob-bars">
	{#each sorted as p, i (p.key)}
		{@const isTop = p.key === top}
		<div class="group">
			<div class="mb-0.5 flex items-baseline justify-between gap-2 text-[12px]">
				<span class="flex min-w-0 items-center gap-1.5 truncate {isTop ? 'text-ink' : 'text-mute'}">
					<span class="h-1.5 w-1.5 shrink-0 rounded-full" style="background: {SEVERITY_COLOR[p.severity]}"></span>
					<span class="truncate">{p.zh}</span>
					{#if !compact}<span class="num text-[10px] text-dim">{p.en}</span>{/if}
					{#if groundTruth === p.key}<span class="chip !px-1 !py-0 text-[9px] text-ok">金标准</span>{/if}
				</span>
				<span class="num shrink-0 {isTop ? 'text-cyan' : 'text-mute'}">{(p.prob * 100).toFixed(1)}%</span>
			</div>
			<div class="relative h-[6px] overflow-hidden rounded-full bg-white/[0.05]">
				<div
					class="absolute inset-y-0 left-0 rounded-full transition-[width] duration-[900ms] ease-out"
					style="width: {mounted ? Math.max(p.prob * 100, 0.6) : 0}%; transition-delay: {i * 70}ms; background: {isTop
						? `linear-gradient(90deg, ${SEVERITY_COLOR[p.severity]}99, ${SEVERITY_COLOR[p.severity]})`
						: 'rgb(148 163 184 / 0.45)'}; box-shadow: {isTop ? `0 0 12px ${SEVERITY_COLOR[p.severity]}aa` : 'none'}"
				></div>
			</div>
		</div>
	{/each}
</div>
