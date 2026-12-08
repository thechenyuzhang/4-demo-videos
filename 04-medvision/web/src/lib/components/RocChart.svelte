<script lang="ts">
	import { scaleLinear, line } from 'd3';

	interface Curve {
		label: string;
		auc: number;
		fpr: number[];
		tpr: number[];
	}
	interface Props {
		curves: Curve[];
		colors: string[];
		names: string[];
		size?: number;
	}
	let { curves, colors, names, size = 260 }: Props = $props();
	let active = $state<number | null>(null);
	const m = { t: 8, r: 8, b: 26, l: 34 };
	const x = $derived(scaleLinear().domain([0, 1]).range([m.l, size - m.r]));
	const y = $derived(scaleLinear().domain([0, 1]).range([size - m.b, m.t]));
	const path = $derived(
		line<[number, number]>()
			.x((d) => x(d[0]))
			.y((d) => y(d[1]))
	);
	const ticks = [0, 0.25, 0.5, 0.75, 1];
</script>

<div class="flex gap-3" data-demo="roc">
	<svg width={size} height={size} class="shrink-0" role="img">
		{#each ticks as t (t)}
			<line x1={x(t)} x2={x(t)} y1={m.t} y2={size - m.b} stroke="rgba(148,163,184,0.07)" />
			<line x1={m.l} x2={size - m.r} y1={y(t)} y2={y(t)} stroke="rgba(148,163,184,0.07)" />
			<text x={x(t)} y={size - m.b + 12} text-anchor="middle" class="fill-dim num text-[9px]">{t}</text>
			<text x={m.l - 5} y={y(t)} dy="0.32em" text-anchor="end" class="fill-dim num text-[9px]">{t}</text>
		{/each}
		<text x={(m.l + size - m.r) / 2} y={size - 2} text-anchor="middle" class="fill-dim text-[9.5px]">假阳性率 FPR</text>
		<text transform="translate(9 {(m.t + size - m.b) / 2}) rotate(-90)" text-anchor="middle" class="fill-dim text-[9.5px]">真阳性率 TPR</text>
		<line x1={x(0)} y1={y(0)} x2={x(1)} y2={y(1)} stroke="rgba(148,163,184,0.35)" stroke-dasharray="4 4" />
		{#each curves as c, i (c.label)}
			<path
				d={path(c.fpr.map((f, k) => [f, c.tpr[k]] as [number, number]))}
				fill="none"
				stroke={colors[i % colors.length]}
				stroke-width={active === i ? 2.6 : 1.6}
				opacity={active == null || active === i ? 1 : 0.15}
				style="filter: drop-shadow(0 0 3px {colors[i % colors.length]}88); transition: opacity .15s"
			/>
		{/each}
	</svg>
	<div class="flex min-w-0 flex-1 flex-col justify-center gap-0.5">
		{#each curves as c, i (c.label)}
			<button
				class="flex items-center gap-2 rounded px-1.5 py-[3px] text-left text-[11px] hover:bg-white/5 {active === i ? 'bg-white/5' : ''}"
				onmouseenter={() => (active = i)}
				onmouseleave={() => (active = null)}
				data-demo="roc-{c.label}"
			>
				<span class="h-0.5 w-3 shrink-0" style="background: {colors[i % colors.length]}"></span>
				<span class="truncate text-mute">{names[i] ?? c.label}</span>
				<span class="num ml-auto text-ink">{c.auc.toFixed(3)}</span>
			</button>
		{/each}
	</div>
</div>
