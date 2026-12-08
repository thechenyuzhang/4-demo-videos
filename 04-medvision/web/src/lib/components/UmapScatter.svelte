<script lang="ts">
	import { onMount } from 'svelte';
	import { select } from 'd3-selection';
	import { zoom as d3zoom, zoomIdentity, type ZoomTransform } from 'd3-zoom';
	import { quadtree, type Quadtree } from 'd3-quadtree';
	import type { EmbeddingPayload, Neighbor } from '#lib/types.ts';
	import { CLASS_PALETTE } from '#lib/state.svelte.ts';

	interface Props {
		data: EmbeddingPayload;
		hidden: Set<number>;
		showErrors: boolean;
		current?: { xy: [number, number]; neighbors: Neighbor[]; label: string } | null;
		highlight?: number | null;
		selected?: number | null;
		onselect?: (i: number) => void;
	}
	let { data, hidden, showErrors, current = null, highlight = null, selected = null, onselect }: Props = $props();

	let host: HTMLDivElement;
	let canvas: HTMLCanvasElement;
	let w = $state(0);
	let h = $state(0);
	let dpr = 1;
	let t = $state<ZoomTransform>(zoomIdentity);
	let hover = $state<{ i: number; x: number; y: number } | null>(null);
	let tree: Quadtree<number> | null = null;

	const pad = 28;
	const base = $derived.by(() => {
		const s = Math.min(w, h) / 2 - pad;
		return { cx: w / 2, cy: h / 2, s };
	});
	const sx = (x: number) => t.applyX(base.cx + x * base.s);
	const sy = (y: number) => t.applyY(base.cy - y * base.s);

	function rebuildTree() {
		tree = quadtree<number>()
			.x((i) => base.cx + data.points[i][0] * base.s)
			.y((i) => base.cy - data.points[i][1] * base.s)
			.addAll(data.points.map((_, i) => i).filter((i) => !hidden.has(data.points[i][2])));
	}

	function draw() {
		if (!canvas || !w) return;
		const ctx = canvas.getContext('2d')!;
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.clearRect(0, 0, w, h);
		// faint radial guides
		ctx.strokeStyle = 'rgba(34,211,238,0.06)';
		ctx.lineWidth = 1;
		for (const r of [0.33, 0.66, 1]) {
			ctx.beginPath();
			ctx.arc(sx(0), sy(0), r * base.s * t.k, 0, Math.PI * 2);
			ctx.stroke();
		}
		const r = Math.min(5, 2.4 * Math.sqrt(t.k));
		for (let i = 0; i < data.points.length; i++) {
			const [x, y, lab, pred] = data.points[i];
			if (hidden.has(lab)) continue;
			const px = sx(x);
			const py = sy(y);
			if (px < -10 || py < -10 || px > w + 10 || py > h + 10) continue;
			const col = CLASS_PALETTE[lab % CLASS_PALETTE.length];
			if (showErrors && pred !== lab) {
				ctx.strokeStyle = '#f43f5e';
				ctx.lineWidth = 1.4;
				ctx.beginPath();
				ctx.arc(px, py, r + 2.2, 0, Math.PI * 2);
				ctx.stroke();
			}
			ctx.globalAlpha = 0.78;
			ctx.fillStyle = col;
			ctx.beginPath();
			ctx.arc(px, py, r, 0, Math.PI * 2);
			ctx.fill();
			ctx.globalAlpha = 1;
		}
		if (current) {
			ctx.strokeStyle = 'rgba(34,211,238,0.55)';
			ctx.lineWidth = 1;
			ctx.setLineDash([3, 3]);
			for (const n of current.neighbors) {
				const p = data.points[n.case];
				if (!p) continue;
				ctx.beginPath();
				ctx.moveTo(sx(current.xy[0]), sy(current.xy[1]));
				ctx.lineTo(sx(p[0]), sy(p[1]));
				ctx.stroke();
			}
			ctx.setLineDash([]);
			for (const n of current.neighbors) {
				const p = data.points[n.case];
				if (!p) continue;
				ctx.strokeStyle = n.case === highlight ? '#ffffff' : '#22d3ee';
				ctx.lineWidth = n.case === highlight ? 2.4 : 1.5;
				ctx.beginPath();
				ctx.arc(sx(p[0]), sy(p[1]), r + 3.5, 0, Math.PI * 2);
				ctx.stroke();
			}
		}
		for (const idx of [highlight, selected]) {
			if (idx == null || !data.points[idx]) continue;
			const p = data.points[idx];
			ctx.strokeStyle = '#ffffff';
			ctx.lineWidth = 2;
			ctx.beginPath();
			ctx.arc(sx(p[0]), sy(p[1]), r + 5, 0, Math.PI * 2);
			ctx.stroke();
		}
	}

	$effect(() => {
		void [t, w, h, hidden, showErrors, current, highlight, selected, data];
		draw();
	});
	$effect(() => {
		void [data, hidden, w, h];
		rebuildTree();
	});

	function onMove(e: PointerEvent) {
		const rect = canvas.getBoundingClientRect();
		const mx = e.clientX - rect.left;
		const my = e.clientY - rect.top;
		const [ux, uy] = t.invert([mx, my]);
		const found = tree?.find(ux, uy, 10 / t.k);
		hover = found != null ? { i: found, x: mx, y: my } : null;
	}

	onMount(() => {
		const ro = new ResizeObserver(() => {
			const r = host.getBoundingClientRect();
			dpr = window.devicePixelRatio || 1;
			w = r.width;
			h = r.height;
			canvas.width = Math.round(w * dpr);
			canvas.height = Math.round(h * dpr);
			canvas.style.width = `${w}px`;
			canvas.style.height = `${h}px`;
		});
		ro.observe(host);
		const z = d3zoom<HTMLCanvasElement, unknown>()
			.scaleExtent([0.6, 14])
			.on('zoom', (ev) => (t = ev.transform));
		select(canvas).call(z).on('dblclick.zoom', null);
		resetZoom = () => select(canvas).transition().duration(500).call(z.transform, zoomIdentity);
		focusOn = (x: number, y: number, k = 2.6) => {
			const px = base.cx + x * base.s;
			const py = base.cy - y * base.s;
			select(canvas)
				.transition()
				.duration(900)
				.call(z.transform, zoomIdentity.translate(w / 2, h / 2).scale(k).translate(-px, -py));
		};
		return () => ro.disconnect();
	});

	let resetZoom = () => {};
	let focusOn = (_x: number, _y: number, _k?: number) => {};
	export function reset() {
		resetZoom();
	}
	export function focus(x: number, y: number, k?: number) {
		focusOn(x, y, k);
	}

	const cols = $derived(data.meta?.cols ?? 40);
</script>

<div bind:this={host} class="relative h-full w-full" data-demo="umap">
	<canvas
		bind:this={canvas}
		class="absolute inset-0 cursor-crosshair"
		onpointermove={onMove}
		onpointerleave={() => (hover = null)}
		onclick={() => hover && onselect?.(hover.i)}
	></canvas>

	{#if current}
		{@const cx = sx(current.xy[0])}
		{@const cy = sy(current.xy[1])}
		<!-- 40×40 box centred on the projected point (non-zero size so it can be located / highlighted) -->
		<div class="pointer-events-none absolute h-10 w-10" style="left: {cx - 20}px; top: {cy - 20}px" data-demo="umap-current">
			<div class="absolute inset-0 rounded-full border-2 border-cyan animate-pulse-ring"></div>
			<div class="absolute inset-0 rounded-full border border-cyan/60 animate-pulse-ring [animation-delay:0.9s]"></div>
			<div class="absolute top-[13px] left-[13px] h-[14px] w-[14px] rotate-45 border-2 border-white bg-cyan shadow-[0_0_16px_#22d3ee]"></div>
			<div class="absolute top-8 left-8 whitespace-nowrap rounded-sm border border-cyan/50 bg-void/85 px-1.5 py-0.5 num text-[10.5px] text-cyan">
				{current.label}
			</div>
		</div>
	{/if}

	{#if hover}
		{@const p = data.points[hover.i]}
		{@const lab = data.classes[p[2]]}
		{@const pred = data.classes[p[3]]}
		<div
			class="pointer-events-none absolute z-10 flex gap-2.5 rounded-md border border-cyan/40 bg-void/95 p-2 shadow-2xl"
			style="left: {Math.min(hover.x + 14, w - 250)}px; top: {Math.min(hover.y + 14, h - 110)}px"
			data-demo="umap-tooltip"
		>
			<div
				class="h-[84px] w-[84px] shrink-0 rounded-sm border border-line"
				style="background-image: url(/api/tasks/{data.task}/sprite.webp); background-size: {cols * 84}px auto; background-position: -{(hover.i % cols) * 84}px -{Math.floor(hover.i / cols) * 84}px; image-rendering: auto"
			></div>
			<div class="w-[130px] text-[11.5px] leading-snug">
				<div class="num text-[10px] text-dim">CASE #{hover.i}</div>
				<div class="mt-0.5">金标准 <b style="color: {CLASS_PALETTE[p[2] % CLASS_PALETTE.length]}">{lab.zh}</b></div>
				<div class={p[3] !== p[2] ? 'text-crit' : 'text-mute'}>预测 {pred.zh}</div>
				<div class="num text-mute">置信度 {(p[4] * 100).toFixed(1)}%</div>
			</div>
		</div>
	{/if}
</div>
