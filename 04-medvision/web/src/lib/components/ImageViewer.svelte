<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { Move, ZoomIn, SunMoon, Ruler, Contrast, RotateCcw, Flame, SquareDashed, Eraser } from '@lucide/svelte';
	import { colorize, loadImage } from '#lib/colormap.ts';

	type Tool = 'pan' | 'zoom' | 'wl' | 'ruler';
	interface Overlay {
		tl: string[];
		tr: string[];
		bl?: string[];
		br: string[];
	}
	interface Props {
		src: string | null;
		heatmap?: string | null;
		showHeat?: boolean;
		heatOpacity?: number;
		cmap?: string;
		bbox?: [number, number, number, number] | null;
		showBox?: boolean;
		scanning?: boolean;
		overlay?: Overlay | null;
		orientation?: { left: string; right: string } | null;
		fov?: { size: number; unit: string } | null;
		compact?: boolean;
		histogram?: number[];
		window?: { w: number; l: number };
		onToggleHeat?: () => void;
		onToggleBox?: () => void;
	}

	let {
		src,
		heatmap = null,
		showHeat = true,
		heatOpacity = 0.55,
		cmap = 'jet',
		bbox = null,
		showBox = false,
		scanning = false,
		overlay = null,
		orientation = null,
		fov = null,
		compact = false,
		histogram = $bindable([]),
		window: win = $bindable({ w: 255, l: 128 }),
		onToggleHeat,
		onToggleBox
	}: Props = $props();

	let host: HTMLDivElement;
	let canvas: HTMLCanvasElement;
	let cw = $state(0);
	let ch = $state(0);
	let dpr = 1;

	let tool = $state<Tool>('pan');
	let invert = $state(false);
	let scale = $state(1);
	let tx = $state(0);
	let ty = $state(0);
	let userMoved = false;

	let imgW = $state(0);
	let imgH = $state(0);
	let base: ImageData | null = null;
	let processed: HTMLCanvasElement | null = null;
	let heatCanvas = $state<HTMLCanvasElement | null>(null);
	let loaded = $state(false);
	let loadError = $state<string | null>(null);

	let rulers = $state<{ a: [number, number]; b: [number, number] }[]>([]);
	let cursor = $state<{ x: number; y: number; v: number } | null>(null);
	let drag: {
		mode: Tool;
		sx: number;
		sy: number;
		tx: number;
		ty: number;
		w: number;
		l: number;
		scale: number;
	} | null = null;

	// ---------------------------------------------------------------- loading
	$effect(() => {
		const url = src;
		loaded = false;
		loadError = null;
		rulers = [];
		if (!url) return;
		let cancelled = false;
		loadImage(url)
			.then((img) => {
				if (cancelled) return;
				const c = document.createElement('canvas');
				c.width = img.naturalWidth;
				c.height = img.naturalHeight;
				const ctx = c.getContext('2d', { willReadFrequently: true })!;
				ctx.drawImage(img, 0, 0);
				base = ctx.getImageData(0, 0, c.width, c.height);
				processed = c;
				imgW = c.width;
				imgH = c.height;
				const hist = new Array(256).fill(0);
				const px = base.data;
				for (let i = 0; i < px.length; i += 4) hist[Math.round(0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2])]++;
				histogram = hist;
				win = { w: 255, l: 128 };
				invert = false;
				userMoved = false;
				fit();
				applyWindow();
				loaded = true;
			})
			.catch((e) => !cancelled && (loadError = e.message));
		return () => {
			cancelled = true;
		};
	});

	$effect(() => {
		const url = heatmap;
		const map = cmap;
		heatCanvas = null;
		if (!url) return;
		let cancelled = false;
		loadImage(url).then((img) => {
			if (!cancelled) heatCanvas = colorize(img, map, { alpha: true });
		});
		return () => {
			cancelled = true;
		};
	});

	function applyWindow() {
		if (!base || !processed) return;
		const lo = win.l - win.w / 2;
		const lut = new Uint8ClampedArray(256);
		for (let v = 0; v < 256; v++) {
			const o = ((v - lo) / Math.max(win.w, 1)) * 255;
			lut[v] = invert ? 255 - o : o;
		}
		const out = new ImageData(base.width, base.height);
		const s = base.data;
		const d = out.data;
		for (let i = 0; i < s.length; i += 4) {
			d[i] = lut[s[i]];
			d[i + 1] = lut[s[i + 1]];
			d[i + 2] = lut[s[i + 2]];
			d[i + 3] = 255;
		}
		processed.getContext('2d')!.putImageData(out, 0, 0);
	}

	$effect(() => {
		void win.w;
		void win.l;
		void invert;
		untrack(() => {
			applyWindow();
			draw();
		});
	});

	// ---------------------------------------------------------------- view
	export function fit() {
		if (!imgW || !cw) return;
		scale = Math.min(cw / imgW, ch / imgH) * 0.92;
		tx = (cw - imgW * scale) / 2;
		ty = (ch - imgH * scale) / 2;
	}

	export function reset() {
		win = { w: 255, l: 128 };
		invert = false;
		rulers = [];
		userMoved = false;
		fit();
	}

	export function toggleInvert() {
		invert = !invert;
	}

	export function setTool(t: Tool) {
		tool = t;
	}

	function toImage(ex: number, ey: number): [number, number] {
		return [(ex - tx) / scale, (ey - ty) / scale];
	}

	function draw() {
		if (!canvas) return;
		const ctx = canvas.getContext('2d')!;
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.fillStyle = '#000';
		ctx.fillRect(0, 0, canvas.width, canvas.height);
		if (!processed || !imgW) return;
		ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * tx, dpr * ty);
		ctx.imageSmoothingEnabled = scale < 6;
		ctx.imageSmoothingQuality = 'high';
		ctx.drawImage(processed, 0, 0);
		if (showHeat && heatCanvas) {
			ctx.globalAlpha = heatOpacity;
			ctx.imageSmoothingEnabled = true;
			ctx.drawImage(heatCanvas, 0, 0, imgW, imgH);
			ctx.globalAlpha = 1;
		}
		if (showBox && bbox) {
			const [x0, y0, x1, y1] = bbox;
			ctx.setLineDash([6 / scale, 4 / scale]);
			ctx.lineWidth = 1.5 / scale;
			ctx.strokeStyle = '#22d3ee';
			ctx.strokeRect(x0 * imgW, y0 * imgH, (x1 - x0) * imgW, (y1 - y0) * imgH);
			ctx.setLineDash([]);
		}
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.font = '600 11px "JetBrains Mono", monospace';
		for (const r of rulers) {
			const ax = r.a[0] * scale + tx;
			const ay = r.a[1] * scale + ty;
			const bx = r.b[0] * scale + tx;
			const by = r.b[1] * scale + ty;
			ctx.strokeStyle = '#facc15';
			ctx.lineWidth = 1.5;
			ctx.shadowColor = 'rgba(250,204,21,0.7)';
			ctx.shadowBlur = 6;
			ctx.beginPath();
			ctx.moveTo(ax, ay);
			ctx.lineTo(bx, by);
			ctx.stroke();
			ctx.shadowBlur = 0;
			for (const [x, y] of [
				[ax, ay],
				[bx, by]
			]) {
				ctx.beginPath();
				ctx.arc(x, y, 3.5, 0, Math.PI * 2);
				ctx.fillStyle = '#facc15';
				ctx.fill();
			}
			const label = rulerLabel(r);
			const mx = (ax + bx) / 2 + 8;
			const my = (ay + by) / 2 - 8;
			const w = ctx.measureText(label).width + 10;
			ctx.fillStyle = 'rgba(5,7,13,0.85)';
			ctx.fillRect(mx - 5, my - 13, w, 18);
			ctx.strokeStyle = 'rgba(250,204,21,0.6)';
			ctx.lineWidth = 1;
			ctx.strokeRect(mx - 5, my - 13, w, 18);
			ctx.fillStyle = '#fde68a';
			ctx.fillText(label, mx, my);
		}
	}

	function rulerLabel(r: { a: [number, number]; b: [number, number] }) {
		const px = Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]);
		if (!fov) return `${px.toFixed(1)} px`;
		const phys = (px * fov.size) / Math.max(imgW, imgH);
		return `${px.toFixed(0)} px · ≈${phys.toFixed(phys < 10 ? 2 : 1)} ${fov.unit}`;
	}

	$effect(() => {
		void [scale, tx, ty, heatCanvas, showHeat, heatOpacity, showBox, bbox, rulers, cw, ch];
		draw();
	});

	// ---------------------------------------------------------------- interaction
	function onDown(e: PointerEvent) {
		if (!loaded) return;
		canvas.setPointerCapture(e.pointerId);
		const r = canvas.getBoundingClientRect();
		const ex = e.clientX - r.left;
		const ey = e.clientY - r.top;
		const mode: Tool = e.button === 2 ? 'wl' : e.button === 1 ? 'pan' : tool;
		drag = { mode, sx: ex, sy: ey, tx, ty, w: win.w, l: win.l, scale };
		if (mode === 'ruler') {
			const p = toImage(ex, ey);
			rulers = [...rulers, { a: p, b: p }];
		}
	}

	function onMove(e: PointerEvent) {
		const r = canvas.getBoundingClientRect();
		const ex = e.clientX - r.left;
		const ey = e.clientY - r.top;
		const [ix, iy] = toImage(ex, ey);
		if (base && ix >= 0 && iy >= 0 && ix < imgW && iy < imgH) {
			const i = (Math.floor(iy) * imgW + Math.floor(ix)) * 4;
			const v = Math.round(0.299 * base.data[i] + 0.587 * base.data[i + 1] + 0.114 * base.data[i + 2]);
			cursor = { x: Math.floor(ix), y: Math.floor(iy), v };
		} else cursor = null;
		if (!drag) return;
		const dx = ex - drag.sx;
		const dy = ey - drag.sy;
		userMoved = true;
		if (drag.mode === 'pan') {
			tx = drag.tx + dx;
			ty = drag.ty + dy;
		} else if (drag.mode === 'zoom') {
			const f = Math.exp(-dy / 200);
			zoomAt(drag.sx, drag.sy, (drag.scale * f) / scale);
		} else if (drag.mode === 'wl') {
			win = {
				w: Math.min(512, Math.max(4, drag.w + dx * 0.9)),
				l: Math.min(255, Math.max(0, drag.l - dy * 0.6))
			};
		} else if (drag.mode === 'ruler' && rulers.length) {
			const last = rulers[rulers.length - 1];
			rulers = [...rulers.slice(0, -1), { a: last.a, b: [ix, iy] }];
		}
	}

	function onUp(e: PointerEvent) {
		if (drag?.mode === 'ruler' && rulers.length) {
			const last = rulers[rulers.length - 1];
			if (Math.hypot(last.b[0] - last.a[0], last.b[1] - last.a[1]) < 2) rulers = rulers.slice(0, -1);
		}
		drag = null;
		canvas.releasePointerCapture(e.pointerId);
	}

	function zoomAt(ex: number, ey: number, factor: number) {
		const ns = Math.min(40, Math.max(0.1, scale * factor));
		const f = ns / scale;
		tx = ex - (ex - tx) * f;
		ty = ey - (ey - ty) * f;
		scale = ns;
	}

	function onWheel(e: WheelEvent) {
		e.preventDefault();
		const r = canvas.getBoundingClientRect();
		userMoved = true;
		zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY / 400));
	}

	onMount(() => {
		const ro = new ResizeObserver(() => {
			const r = host.getBoundingClientRect();
			dpr = window.devicePixelRatio || 1;
			cw = r.width;
			ch = r.height;
			canvas.width = Math.round(r.width * dpr);
			canvas.height = Math.round(r.height * dpr);
			canvas.style.width = `${r.width}px`;
			canvas.style.height = `${r.height}px`;
			if (!userMoved) fit();
			draw();
		});
		ro.observe(host);
		canvas.addEventListener('wheel', onWheel, { passive: false });
		return () => {
			ro.disconnect();
			canvas.removeEventListener('wheel', onWheel);
		};
	});

	const tools: { key: Tool; label: string; icon: typeof Move; hint: string }[] = [
		{ key: 'pan', label: '平移', icon: Move, hint: '拖动平移 · 滚轮缩放' },
		{ key: 'zoom', label: '缩放', icon: ZoomIn, hint: '上下拖动缩放' },
		{ key: 'wl', label: '窗宽/窗位', icon: SunMoon, hint: '左右调窗宽 · 上下调窗位（右键随时可用）' },
		{ key: 'ruler', label: '测距', icon: Ruler, hint: '拖动测量距离' }
	];
</script>

<div bind:this={host} class="relative h-full w-full overflow-hidden rounded-[3px] bg-black" data-demo="viewer">
	<canvas
		bind:this={canvas}
		class="absolute inset-0 touch-none {tool === 'ruler' ? 'cursor-crosshair' : tool === 'wl' ? 'cursor-ns-resize' : tool === 'zoom' ? 'cursor-zoom-in' : 'cursor-grab'}"
		onpointerdown={onDown}
		onpointermove={onMove}
		onpointerup={onUp}
		onpointerleave={() => (cursor = null)}
		ondblclick={() => {
			userMoved = false;
			fit();
		}}
		oncontextmenu={(e) => e.preventDefault()}
		data-demo="viewer-canvas"
	></canvas>

	{#if !src}
		<div class="absolute inset-0 grid place-items-center text-dim">
			<div class="flex flex-col items-center gap-2">
				<svg viewBox="0 0 80 80" class="h-16 w-16 opacity-50"
					><rect x="6" y="6" width="68" height="68" fill="none" stroke="currentColor" stroke-dasharray="4 4" /><path
						d="M22 40h36M40 22v36"
						stroke="currentColor"
					/></svg
				>
				<span class="text-xs">从左侧样例库选择影像，或拖拽上传</span>
			</div>
		</div>
	{:else if loadError}
		<div class="absolute inset-0 grid place-items-center text-crit">{loadError}</div>
	{:else if !loaded}
		<div class="absolute inset-0 grid place-items-center"><div class="skeleton h-2/3 w-2/3"></div></div>
	{/if}

	{#if overlay && loaded}
		<div class="pointer-events-none absolute inset-0 p-3 num text-[11px] leading-[1.55] text-slate-300 [text-shadow:0_1px_2px_#000]">
			<div class="absolute top-2.5 left-3">
				{#each overlay.tl as line, i (i)}<div class={i === 0 ? 'text-cyan' : ''}>{line}</div>{/each}
			</div>
			<div class="absolute top-2.5 right-3 text-right">
				{#each overlay.tr as line, i (i)}<div>{line}</div>{/each}
			</div>
			<div class="absolute bottom-2.5 left-3">
				{#each overlay.bl ?? [] as line, i (i)}<div>{line}</div>{/each}
				<div>W {win.w.toFixed(0)} · L {win.l.toFixed(0)}{invert ? ' · INV' : ''}</div>
				<div>Zoom {(scale * 100).toFixed(0)}% · {imgW}×{imgH}</div>
				<div class="text-dim">{cursor ? `X ${cursor.x} Y ${cursor.y} · Val ${cursor.v}` : 'X — Y — · Val —'}</div>
			</div>
			<div class="absolute right-3 bottom-2.5 text-right">
				{#each overlay.br as line, i (i)}<div class={i === overlay.br.length - 1 ? 'text-amber/80' : ''}>{line}</div>{/each}
			</div>
			{#if orientation}
				<div class="absolute top-1/2 left-[58px] -translate-y-1/2 text-[13px] text-cyan/80">{orientation.left}</div>
				<div class="absolute top-1/2 right-3 -translate-y-1/2 text-[13px] text-cyan/80">{orientation.right}</div>
			{/if}
		</div>
	{/if}

	{#if scanning}
		<div class="pointer-events-none absolute inset-0 overflow-hidden" data-demo="scanning">
			<div
				class="absolute inset-0 opacity-40 [background-image:linear-gradient(rgba(34,211,238,0.12)_1px,transparent_1px),linear-gradient(90deg,rgba(34,211,238,0.12)_1px,transparent_1px)] [background-size:32px_32px]"
			></div>
			<div
				class="absolute inset-x-0 top-0 h-[12%] animate-scan bg-gradient-to-b from-transparent via-cyan/25 to-cyan/70 shadow-[0_8px_30px_rgba(34,211,238,0.6)]"
			></div>
			<div class="absolute inset-x-0 top-1/2 flex justify-center">
				<span class="num rounded-sm border border-cyan/50 bg-void/80 px-3 py-1 text-[11px] tracking-[0.3em] text-cyan glow-text"
					>ANALYZING · PyTorch MPS</span
				>
			</div>
		</div>
	{/if}

	{#if !compact}
		<div class="absolute top-1/2 left-2 flex -translate-y-1/2 flex-col gap-1 rounded-md border border-line bg-void/75 p-1 backdrop-blur" data-demo="viewer-toolbar">
			{#each tools as t (t.key)}
				<button
					class="icon-btn"
					aria-pressed={tool === t.key}
					title="{t.label} · {t.hint}"
					onclick={() => (tool = t.key)}
					data-demo="tool-{t.key}"
				>
					<t.icon size={16} strokeWidth={1.7} />
				</button>
			{/each}
			<div class="mx-1 my-0.5 h-px bg-line"></div>
			<button class="icon-btn" aria-pressed={invert} title="反色 (I)" onclick={() => (invert = !invert)} data-demo="tool-invert">
				<Contrast size={16} strokeWidth={1.7} />
			</button>
			{#if onToggleHeat}
				<button class="icon-btn" aria-pressed={showHeat} title="Grad-CAM 热力图 (H)" onclick={onToggleHeat} data-demo="tool-heat">
					<Flame size={16} strokeWidth={1.7} />
				</button>
			{/if}
			{#if onToggleBox}
				<button class="icon-btn" aria-pressed={showBox} title="显著区域外接框" onclick={onToggleBox} data-demo="tool-box">
					<SquareDashed size={16} strokeWidth={1.7} />
				</button>
			{/if}
			<button class="icon-btn" title="清除测量" onclick={() => (rulers = [])} data-demo="tool-clear">
				<Eraser size={16} strokeWidth={1.7} />
			</button>
			<button class="icon-btn" title="复位 (R)" onclick={reset} data-demo="tool-reset">
				<RotateCcw size={16} strokeWidth={1.7} />
			</button>
		</div>
	{/if}
</div>
