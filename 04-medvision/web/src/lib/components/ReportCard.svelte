<script lang="ts">
	import { ClipboardList, Eye, Stethoscope, Gauge, ListChecks, TriangleExclamationPoint, BadgeCheck } from '@lucide/svelte';
	import type { Report } from '#lib/types.ts';

	interface Props {
		report: Report;
		compact?: boolean;
	}
	let { report: r, compact = false }: Props = $props();
	const levelPct = $derived(r.confidence.level === '高' ? 92 : r.confidence.level === '中' ? 62 : 32);
	const levelColor = $derived(r.confidence.level === '高' ? '#34d399' : r.confidence.level === '中' ? '#f59e0b' : '#f43f5e');
</script>

<article class="overflow-hidden rounded-md border {r.critical ? 'border-crit/50' : 'border-cyan/35'} bg-[#08101e] animate-rise" data-demo="report-card">
	<header class="flex items-center gap-2 border-b border-line bg-gradient-to-r {r.critical ? 'from-crit/15' : 'from-cyan/12'} to-transparent px-4 py-2.5">
		<ClipboardList size={16} class={r.critical ? 'text-crit' : 'text-cyan'} />
		<span class="text-[13.5px] font-semibold">结构化影像报告</span>
		<span class="num text-[10.5px] tracking-widest text-dim">STRUCTURED REPORT</span>
		<span class="ml-auto chip {r.status === 'final' ? 'text-ok' : 'text-amber'}">
			{#if r.status === 'final'}<BadgeCheck size={11} /> 已签发{:else}草稿{/if}
		</span>
	</header>
	{#if r.critical}
		<div class="flex items-center gap-2 border-b border-crit/30 bg-crit/10 px-4 py-1.5 text-[12px] text-crit">
			<TriangleExclamationPoint size={14} /> 重要发现：建议优先复核
		</div>
	{/if}
	<div class="grid gap-3 p-4 text-[12.5px] leading-relaxed">
		<section>
			<div class="mb-1 flex items-center gap-1.5 kpi-label"><Stethoscope size={11} /> 检查信息</div>
			<div class="grid grid-cols-2 gap-x-4 gap-y-0.5 num text-[11.5px] text-mute">
				<span>检查号 <b class="text-ink">{r.exam.study_id}</b></span>
				<span>患者 <b class="text-ink">{r.exam.patient_id}</b> {r.exam.sex} {r.exam.age}</span>
				<span class="font-sans">类型 <b class="text-ink">{r.exam.modality_zh}</b> {r.exam.modality}·{r.exam.body_part}</span>
				<span>时间 {r.exam.exam_time}</span>
				{#if !compact}<span class="col-span-2 font-sans">模型 {r.exam.model}</span>{/if}
			</div>
		</section>
		<section>
			<div class="mb-1 flex items-center gap-1.5 kpi-label"><Eye size={11} /> 影像所见 Findings</div>
			<p class="text-ink/90">{r.findings}</p>
		</section>
		<section>
			<div class="mb-1 kpi-label">印象 Impression</div>
			<p class="font-medium {r.critical ? 'text-crit' : 'text-cyan'}">{r.impression}</p>
		</section>
		<section class="flex items-center gap-4">
			<div class="flex items-center gap-1.5 kpi-label"><Gauge size={11} /> 置信度</div>
			<div class="h-1.5 w-28 overflow-hidden rounded-full bg-white/5">
				<div class="h-full rounded-full" style="width: {levelPct}%; background: {levelColor}; box-shadow: 0 0 10px {levelColor}"></div>
			</div>
			<span style="color: {levelColor}" class="font-semibold">{r.confidence.level}</span>
			<span class="num text-[11px] text-mute">{r.confidence.top_label} {(r.confidence.probability * 100).toFixed(1)}%
				{#if r.confidence.neighbor_agreement != null}· 近邻一致 {(r.confidence.neighbor_agreement * 100).toFixed(0)}%{/if}
				· AUC {r.confidence.model_auc.toFixed(3)}</span>
		</section>
		<section>
			<div class="mb-1 flex items-center gap-1.5 kpi-label"><ListChecks size={11} /> 建议</div>
			<ol class="list-decimal space-y-0.5 pl-5 marker:text-dim">
				{#each r.recommendations as rec, i (i)}<li>{rec}</li>{/each}
			</ol>
		</section>
	</div>
	<footer class="flex items-center gap-2 border-t border-line px-4 py-2 text-[10.5px] text-dim">
		<span>起草：{r.author}</span>
		{#if r.signed_by}<span>· 签发：{r.signed_by} {r.signed_at}</span>{/if}
		<span class="ml-auto text-amber/80">⚠ {r.disclaimer}</span>
	</footer>
</article>
