<script lang="ts">
	interface Props {
		bins: number[];
		window?: { w: number; l: number };
		height?: number;
	}
	let { bins, window: win = { w: 255, l: 128 }, height = 74 }: Props = $props();

	const W = 256;
	const path = $derived.by(() => {
		if (!bins.length) return '';
		// log scale keeps sparse tails visible (black backgrounds dominate many modalities)
		const vals = bins.map((b) => Math.log1p(b));
		const max = Math.max(...vals) || 1;
		let d = `M0 ${height}`;
		vals.forEach((v, i) => (d += ` L${i} ${height - (v / max) * (height - 4)}`));
		return d + ` L${W} ${height} Z`;
	});
	const lo = $derived(Math.max(0, win.l - win.w / 2));
	const hi = $derived(Math.min(255, win.l + win.w / 2));
	const stats = $derived.by(() => {
		const n = bins.reduce((a, b) => a + b, 0) || 1;
		const mean = bins.reduce((a, b, i) => a + b * i, 0) / n;
		const sd = Math.sqrt(bins.reduce((a, b, i) => a + b * (i - mean) ** 2, 0) / n);
		return { mean, sd, n };
	});
</script>

<div data-demo="histogram">
	<svg viewBox="0 0 {W} {height}" preserveAspectRatio="none" class="h-[74px] w-full">
		<defs>
			<linearGradient id="hg" x1="0" x2="1">
				<stop offset="0" stop-color="#0e7490" />
				<stop offset="1" stop-color="#a5f3fc" />
			</linearGradient>
		</defs>
		<rect x={lo} y="0" width={Math.max(1, hi - lo)} height={height} fill="rgba(34,211,238,0.08)" />
		<path d={path} fill="url(#hg)" opacity="0.85" />
		<line x1={lo} x2={lo} y1="0" y2={height} stroke="#f59e0b" stroke-width="1" vector-effect="non-scaling-stroke" />
		<line x1={hi} x2={hi} y1="0" y2={height} stroke="#f59e0b" stroke-width="1" vector-effect="non-scaling-stroke" />
	</svg>
	<div class="mt-1 flex justify-between num text-[10px] text-dim">
		<span>0</span>
		<span>μ {stats.mean.toFixed(1)} · σ {stats.sd.toFixed(1)}</span>
		<span>255</span>
	</div>
</div>
