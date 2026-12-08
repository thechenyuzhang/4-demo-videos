<script lang="ts">
	interface Props {
		matrix: number[][];
		labels: string[];
		normalize?: boolean;
		/** available [width, height] in px; the cell size adapts to fit */
		fit?: [number, number];
	}
	let { matrix, labels, normalize = true, fit }: Props = $props();
	let hover = $state<[number, number] | null>(null);

	const rowSums = $derived(matrix.map((r) => r.reduce((a, b) => a + b, 0) || 1));
	const n = $derived(labels.length);
	// y-axis label column sized to the longest class name (CJK ≈ 11px per char)
	const labelW = $derived(Math.min(104, Math.max(48, Math.max(...labels.map((l) => l.length)) * 11 + 10)));
	const short = (l: string) => (cell < 52 && l.length > 3 ? l.slice(0, 2) : l);
	const cell = $derived.by(() => {
		const pref = n <= 2 ? 92 : n <= 4 ? 62 : n <= 7 ? 44 : 38;
		if (!fit || !fit[0] || !fit[1]) return pref;
		const byW = (fit[0] - labelW - 8) / n;
		const byH = (fit[1] - 58) / n;
		return Math.max(24, Math.floor(Math.min(pref, byW, byH)));
	});

	function val(i: number, j: number) {
		return normalize ? matrix[i][j] / rowSums[i] : matrix[i][j];
	}
	function color(i: number, j: number) {
		const f = matrix[i][j] / rowSums[i];
		if (i === j) return `rgba(34, 211, 238, ${0.08 + f * 0.82})`;
		return f > 0 ? `rgba(244, 63, 94, ${Math.min(0.85, 0.08 + f * 2.2)})` : 'rgba(148,163,184,0.03)';
	}
</script>

<div class="relative inline-block" data-demo="confusion">
	<div class="mb-1 flex" style="padding-left: {labelW}px">
		<div class="kpi-label w-full text-center" style="width: {cell * n}px">预测 Predicted →</div>
	</div>
	<div class="flex">
		<div class="flex flex-col">
			{#each labels as l, i (i)}
				<div class="flex items-center justify-end pr-2 text-[10.5px] whitespace-nowrap text-mute" style="height: {cell}px; width: {labelW}px" class:text-ink={hover?.[0] === i}>{l}</div>
			{/each}
		</div>
		<div class="grid border border-line" style="grid-template-columns: repeat({n}, {cell}px)">
			{#each matrix as row, i (i)}
				{#each row as _, j (j)}
					<div
						class="num grid place-items-center border-[0.5px] border-black/40 transition-[outline] {cell < 34 ? 'text-[9px]' : 'text-[10.5px]'} {i === j ? 'text-white' : matrix[i][j] ? 'text-rose-100' : 'text-dim/60'}"
						style="height: {cell}px; background: {color(i, j)}; outline: {hover?.[0] === i && hover?.[1] === j ? '1px solid #22d3ee' : 'none'}"
						onmouseenter={() => (hover = [i, j])}
						onmouseleave={() => (hover = null)}
						role="cell"
						tabindex="-1"
					>
						{normalize ? (val(i, j) * 100).toFixed(val(i, j) >= 0.995 || val(i, j) === 0 ? 0 : 1) : matrix[i][j]}
					</div>
				{/each}
			{/each}
		</div>
	</div>
	<div class="mt-1 flex" style="padding-left: {labelW}px">
		{#each labels as l, j (j)}
			<div class="truncate text-center text-[10px] text-mute" style="width: {cell}px" class:text-ink={hover?.[1] === j} title={l}>{short(l)}</div>
		{/each}
	</div>
	{#if hover}
		<div class="mt-2 text-[11px] text-mute" style="padding-left: {labelW}px">
			真实 <b class="text-ink">{labels[hover[0]]}</b> → 预测 <b class="text-ink">{labels[hover[1]]}</b>：<span class="num text-cyan">{matrix[hover[0]][hover[1]]}</span> 例
			<span class="num">({((matrix[hover[0]][hover[1]] / rowSums[hover[0]]) * 100).toFixed(1)}%)</span>
		</div>
	{:else}
		<div class="mt-2 text-[11px] text-dim" style="padding-left: {labelW}px">行归一化 (%) · 对角线 = 召回率 · 悬停查看例数</div>
	{/if}
</div>
