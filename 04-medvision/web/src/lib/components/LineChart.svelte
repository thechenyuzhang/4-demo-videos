<script lang="ts">
	import { scaleLinear } from 'd3';
	import { line, curveMonotoneX } from 'd3';

	export interface Series {
		name: string;
		color: string;
		values: [number, number][];
		dashed?: boolean;
	}
	interface Props {
		series: Series[];
		yDomain?: [number, number];
		marker?: number | null;
		markerLabel?: string;
		yFormat?: (v: number) => string;
		height?: number;
	}
	let { series, yDomain, marker = null, markerLabel = 'best', yFormat = (v) => v.toFixed(2), height = 180 }: Props = $props();

	let width = $state(400);
	const m = { t: 10, r: 12, b: 22, l: 40 };
	let hoverX = $state<number | null>(null);

	const xs = $derived(series.flatMap((s) => s.values.map((v) => v[0])));
	const ys = $derived(series.flatMap((s) => s.values.map((v) => v[1])));
	const x = $derived(
		scaleLinear()
			.domain([Math.min(...xs, 1), Math.max(...xs, 2)])
			.range([m.l, width - m.r])
	);
	const y = $derived.by(() => {
		if (yDomain) return scaleLinear().domain(yDomain).range([height - m.b, m.t]);
		const lo = Math.min(...ys);
		const hi = Math.max(...ys);
		const pad = (hi - lo) * 0.08 || 0.05;
		return scaleLinear()
			.domain([lo - pad, hi + pad])
			.nice(5)
			.range([height - m.b, m.t]);
	});
	const path = $derived(
		line<[number, number]>()
			.x((d) => x(d[0]))
			.y((d) => y(d[1]))
			.curve(curveMonotoneX)
	);
	const xticks = $derived(x.ticks(Math.min(12, Math.max(...xs, 2))).filter((t) => Number.isInteger(t)));

	function onMove(e: MouseEvent) {
		const rect = (e.currentTarget as SVGElement).getBoundingClientRect();
		const px = e.clientX - rect.left;
		const v = Math.round(x.invert(px));
		const [lo, hi] = x.domain();
		hoverX = v >= lo && v <= hi ? v : null;
	}
</script>

<div class="relative w-full" bind:clientWidth={width}>
	<svg {width} {height} class="block" onmousemove={onMove} onmouseleave={() => (hoverX = null)} role="img">
		{#each y.ticks(5) as t (t)}
			<line x1={m.l} x2={width - m.r} y1={y(t)} y2={y(t)} stroke="rgba(148,163,184,0.08)" />
			<text x={m.l - 6} y={y(t)} dy="0.32em" text-anchor="end" class="fill-dim num text-[9.5px]">{yFormat(t)}</text>
		{/each}
		{#each xticks as t (t)}
			<text x={x(t)} y={height - 6} text-anchor="middle" class="fill-dim num text-[9.5px]">{t}</text>
		{/each}
		{#if marker != null}
			<line x1={x(marker)} x2={x(marker)} y1={m.t} y2={height - m.b} stroke="#2dd4bf" stroke-dasharray="3 3" opacity="0.6" />
			{@const nearRight = x(marker) > width - m.r - 30}
			<text x={x(marker) + (nearRight ? -4 : 4)} y={m.t + 8} text-anchor={nearRight ? 'end' : 'start'} class="num text-[9px]" fill="#2dd4bf">{markerLabel}</text>
		{/if}
		{#each series as s (s.name)}
			<path d={path(s.values)} fill="none" stroke={s.color} stroke-width="1.8" stroke-dasharray={s.dashed ? '4 3' : undefined} style="filter: drop-shadow(0 0 4px {s.color}66)" />
			{#each s.values as v (v[0])}
				<circle cx={x(v[0])} cy={y(v[1])} r={hoverX === v[0] ? 3.6 : 1.8} fill={s.color} />
			{/each}
		{/each}
		{#if hoverX != null}
			<line x1={x(hoverX)} x2={x(hoverX)} y1={m.t} y2={height - m.b} stroke="rgba(226,232,240,0.25)" />
		{/if}
	</svg>
	{#if hoverX != null}
		{@const left = Math.min(x(hoverX) + 10, width - 150)}
		<div class="pointer-events-none absolute top-1 rounded border border-line-strong bg-abyss/95 px-2 py-1 text-[10.5px] shadow-lg" style="left: {left}px">
			<div class="num mb-0.5 text-dim">epoch {hoverX}</div>
			{#each series as s (s.name)}
				{@const v = s.values.find((p) => p[0] === hoverX)}
				{#if v}
					<div class="flex items-center gap-1.5"><span class="h-0.5 w-2.5" style="background: {s.color}"></span><span class="text-mute">{s.name}</span><span class="num ml-auto pl-3 text-ink">{yFormat(v[1])}</span></div>
				{/if}
			{/each}
		</div>
	{/if}
	<div class="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 pl-10 text-[10.5px] text-mute">
		{#each series as s (s.name)}
			<span class="flex items-center gap-1.5"><span class="h-0.5 w-3" style="background: {s.color}; opacity: {s.dashed ? 0.7 : 1}"></span>{s.name}</span>
		{/each}
	</div>
</div>
