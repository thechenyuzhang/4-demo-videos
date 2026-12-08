<script lang="ts">
	import { goto } from '$app/navigation';
	import {
		Search,
		FileDown,
		FileText,
		Save,
		Stamp,
		Undo2,
		Plus,
		X,
		BotMessageSquare,
		ScanEye,
		LoaderCircle,
		Wand
	} from '@lucide/svelte';
	import { api, streamSSE } from '#lib/api.ts';
	import { app, FLAG_ZH, TASK_SHORT, fmtPct, fmtTime } from '#lib/state.svelte.ts';
	import type { Study, StudyStatus } from '#lib/types.ts';

	let q = $state('');
	let status = $state<'all' | StudyStatus>('all');
	let saving = $state(false);
	let agentDrafting = $state(false);
	let findings = $state('');
	let impression = $state('');
	let recs = $state<string[]>([]);
	let signer = $state('李明（主治医师）');
	let editingFor = '';
	let editingStamp = '';

	const st = $derived(app.current);
	const r = $derived(st?.report ?? null);
	const dirty = $derived(!!r && (findings !== r.findings || impression !== r.impression || JSON.stringify(recs) !== JSON.stringify(r.recommendations)));

	const rows = $derived(
		app.studies.filter((s) => {
			if (status !== 'all' && s.status !== status) return false;
			if (!q.trim()) return true;
			const hay = `${s.id} ${s.patient.id} ${s.analysis?.top.zh ?? ''} ${s.analysis?.modality_zh ?? ''} ${s.filename}`.toLowerCase();
			return hay.includes(q.trim().toLowerCase());
		})
	);
	const counts = $derived({
		all: app.studies.length,
		pending: app.studies.filter((s) => s.status === 'pending').length,
		analyzed: app.studies.filter((s) => s.status === 'analyzed').length,
		draft: app.studies.filter((s) => s.status === 'draft').length,
		final: app.studies.filter((s) => s.status === 'final').length
	});

	$effect(() => {
		const id = st?.id ?? '';
		const stamp = st?.report?.updated_at ?? '';
		if (id !== editingFor || stamp !== editingStamp) {
			editingFor = id;
			editingStamp = stamp;
			findings = st?.report?.findings ?? '';
			impression = st?.report?.impression ?? '';
			recs = [...(st?.report?.recommendations ?? [])];
		}
	});

	async function act(fn: () => Promise<Study>, msg: string) {
		saving = true;
		try {
			const res = await fn();
			app.upsert(res);
			app.toast('ok', msg);
		} catch (e) {
			app.error(e);
		} finally {
			saving = false;
		}
	}

	const save = () => st && act(() => api.editReport(st.id, { findings, impression, recommendations: recs }), `${st.id} 报告已保存`);
	const finalize = async () => {
		if (!st) return;
		if (dirty) await save();
		await act(() => api.finalize(st.id, signer), `${st.id} 报告已签发`);
	};
	const reopen = () => st && act(() => api.reopen(st.id), `${st.id} 已撤回为草稿`);
	const template = async () => {
		if (!st) return;
		if (!st.analysis) {
			const res = await app.analyze(st.id, 'auto');
			if (!res) return;
		}
		await act(() => api.templateReport(st.id), `${st.id} 已生成规则模板草稿`);
	};

	async function agentDraft() {
		if (!st) return;
		agentDrafting = true;
		try {
			const events = await streamSSE<Record<string, unknown>>('/api/agent/chat', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ study_id: st.id, message: '请生成结构化报告' })
			});
			let got = false;
			for await (const ev of events) {
				if (ev.type === 'report') got = true;
				if (ev.type === 'error') app.toast('error', ev.message as string, 7000);
			}
			const fresh = await api.study(st.id);
			app.upsert(fresh);
			if (got) app.toast('ok', `Vision Agent 已起草 ${st.id} 报告`);
		} catch (e) {
			app.error(e);
		} finally {
			agentDrafting = false;
		}
	}

	function download(kind: 'md' | 'pdf') {
		if (!st) return;
		const a = document.createElement('a');
		a.href = `/api/studies/${st.id}/report.${kind}`;
		a.download = `MedVision-${st.id}.${kind}`;
		document.body.appendChild(a);
		a.click();
		a.remove();
		app.toast('info', `正在导出 ${kind === 'md' ? 'Markdown' : 'PDF'}：MedVision-${st.id}.${kind}`);
	}

	const statusTabs: { key: 'all' | StudyStatus; label: string }[] = [
		{ key: 'all', label: '全部' },
		{ key: 'pending', label: '待分析' },
		{ key: 'analyzed', label: '已分析' },
		{ key: 'draft', label: '草稿' },
		{ key: 'final', label: '已签发' }
	];
	const statusTone: Record<StudyStatus, string> = {
		pending: 'text-dim',
		analyzed: 'text-cyan',
		draft: 'text-amber',
		final: 'text-ok'
	};
</script>

<div class="grid h-full grid-cols-[minmax(0,1fr)_640px] gap-3">
	<!-- worklist -->
	<section class="panel flex min-h-0 flex-col">
		<div class="flex items-center gap-3 border-b border-line px-4 py-2.5">
			<div class="panel-title"><b>报告中心</b> WORKLIST</div>
			<div class="seg ml-2">
				{#each statusTabs as t (t.key)}
					<button aria-pressed={status === t.key} onclick={() => (status = t.key)} data-demo="status-{t.key}">
						{t.label} <span class="num text-[10px] text-dim">{counts[t.key]}</span>
					</button>
				{/each}
			</div>
			<div class="relative ml-auto w-60">
				<Search size={14} class="absolute top-1/2 left-2.5 -translate-y-1/2 text-dim" />
				<input class="field !pl-8 text-[12px]" placeholder="检索检查号 / 患者 / 判读" bind:value={q} data-demo="worklist-search" />
			</div>
		</div>
		<div class="min-h-0 flex-1 overflow-y-auto">
			<table class="table-hud text-[12px]" data-demo="worklist">
				<thead>
					<tr><th>检查号</th><th>患者</th><th>模态</th><th>AI 判读</th><th>标记</th><th>报告状态</th><th>来源</th><th>时间</th></tr>
				</thead>
				<tbody>
					{#each rows as s (s.id)}
						<tr aria-selected={app.currentId === s.id} class="cursor-pointer" onclick={() => app.select(s.id)} data-demo="row-{s.id}">
							<td><span class="num text-cyan">{s.id}</span></td>
							<td><span class="num">{s.patient.id}</span> <span class="text-dim">{s.patient.sex} {s.patient.age}</span></td>
							<td>{s.analysis ? TASK_SHORT[s.analysis.task] : '—'}</td>
							<td>
								{#if s.analysis}<span class="sev-{s.analysis.top.severity}">{s.analysis.top.zh}</span> <span class="num text-dim">{fmtPct(s.analysis.top.prob, 0)}</span>{:else}<span class="text-dim">—</span>{/if}
							</td>
							<td>
								{#if s.flag && s.flag !== 'normal'}<span class="chip sev-{s.flag}" style="border-color: currentColor">{FLAG_ZH[s.flag]}</span>{:else}<span class="text-dim">—</span>{/if}
							</td>
							<td><span class={statusTone[s.status]}>● {s.status_zh}</span></td>
							<td class="text-dim">{({ sample: '样例', upload: '上传', batch: '批量' } as const)[s.source]}</td>
							<td class="num text-dim">{fmtTime(s.created_at)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
			{#if !rows.length}<div class="py-16 text-center text-dim">无匹配的检查</div>{/if}
		</div>
	</section>

	<!-- editor -->
	<section class="panel flex min-h-0 flex-col" data-demo="report-editor" data-state={agentDrafting || saving ? 'busy' : r ? r.status : 'empty'}>
		<div class="flex items-center gap-2 border-b border-line px-4 py-2.5">
			<div class="panel-title"><b>报告编辑</b> {st?.id ?? ''}</div>
			{#if r}
				<span class="chip {r.status === 'final' ? 'text-ok' : 'text-amber'}">{r.status === 'final' ? '已签发' : '草稿'}</span>
				<span class="chip">{({ agent: 'Vision Agent', template: '规则模板', edited: '医师编辑' } as const)[r.generated_by]}</span>
			{/if}
			<div class="ml-auto flex gap-1.5">
				<button class="btn" disabled={!r} onclick={() => download('md')} data-demo="export-md"><FileText size={14} /> Markdown</button>
				<button class="btn" disabled={!r} onclick={() => download('pdf')} data-demo="export-pdf"><FileDown size={14} /> PDF</button>
			</div>
		</div>
		<div class="min-h-0 flex-1 overflow-y-auto p-4">
			{#if !st}
				<div class="mt-16 text-center text-dim">从左侧工作列表选择检查</div>
			{:else}
				<div class="mb-4 grid grid-cols-[120px_120px_minmax(0,1fr)] gap-3">
					<img src={st.image_url} alt="" class="aspect-square w-full rounded-sm border border-line bg-black object-contain" />
					{#if st.analysis}
						<img src={st.analysis.artifacts.cam_overlay} alt="Grad-CAM" class="aspect-square w-full rounded-sm border border-line bg-black object-contain" />
					{:else}
						<div class="grid aspect-square place-items-center rounded-sm border border-dashed border-line text-[11px] text-dim">未分析</div>
					{/if}
					<div class="num text-[11.5px] leading-[1.7] text-mute">
						<div>检查号 <span class="text-ink">{st.id}</span> · {st.accession}</div>
						<div>患者 <span class="text-ink">{st.patient.id}</span> · <span class="font-sans">{st.patient.sex} · {st.patient.age}</span></div>
						{#if st.analysis}
							<div class="font-sans">类型 <span class="text-ink">{st.analysis.modality_zh}</span> · {st.analysis.modality}</div>
							<div class="font-sans">AI <span class="sev-{st.analysis.top.severity}">{st.analysis.top.zh}</span> {fmtPct(st.analysis.top.prob)} · 置信度 {st.analysis.confidence_level}</div>
						{/if}
						<div>时间 {st.created_at.slice(0, 16).replace('T', ' ')}</div>
					</div>
				</div>

				{#if r}
					{@const locked = r.status === 'final'}
					{#if r.critical}
						<div class="mb-3 rounded-md border border-crit/40 bg-crit/10 px-3 py-1.5 text-[12px] text-crit">⚠ 重要发现 — 建议优先复核并及时沟通临床</div>
					{/if}
					<label class="mb-1 block kpi-label" for="findings">影像所见 Findings</label>
					<textarea id="findings" class="field mb-3 min-h-[118px] text-[13px] leading-relaxed" bind:value={findings} disabled={locked} data-demo="edit-findings"></textarea>
					<label class="mb-1 block kpi-label" for="impression">印象 Impression</label>
					<textarea id="impression" class="field mb-3 min-h-[60px] text-[13px] leading-relaxed {r.critical ? 'text-crit' : 'text-cyan'}" bind:value={impression} disabled={locked} data-demo="edit-impression"></textarea>
					<div class="mb-1 flex items-center justify-between">
						<span class="kpi-label">建议 Recommendations</span>
						{#if !locked}<button class="btn btn-ghost !h-6 !px-1.5 text-[11px]" onclick={() => (recs = [...recs, ''])} data-demo="add-rec"><Plus size={12} /> 添加</button>{/if}
					</div>
					<div class="mb-3 flex flex-col gap-1.5">
						{#each recs as _, i (i)}
							<div class="flex items-center gap-2">
								<span class="num w-4 text-right text-[11px] text-dim">{i + 1}</span>
								<input class="field !py-1 text-[12.5px]" bind:value={recs[i]} disabled={locked} data-demo="rec-{i}" />
								{#if !locked}<button class="icon-btn !h-7 !w-7" onclick={() => (recs = recs.filter((_, j) => j !== i))}><X size={13} /></button>{/if}
							</div>
						{/each}
					</div>
					<div class="mb-4 grid grid-cols-3 gap-2 rounded-md border border-line bg-black/20 p-2.5 num text-[11px]">
						<div><div class="kpi-label">置信度</div><div class="text-[15px] text-ink">{r.confidence.level}</div></div>
						<div><div class="kpi-label">首位概率</div><div class="text-[15px] text-ink">{fmtPct(r.confidence.probability)}</div></div>
						<div><div class="kpi-label">近邻一致</div><div class="text-[15px] text-ink">{r.confidence.neighbor_agreement != null ? fmtPct(r.confidence.neighbor_agreement, 0) : '—'}</div></div>
					</div>

					<div class="flex flex-wrap items-center gap-2 border-t border-line pt-3">
						{#if !locked}
							<button class="btn" disabled={!dirty || saving} onclick={save} data-demo="save-report"><Save size={14} /> 保存草稿</button>
							<input class="field !w-44 !py-1 text-[12px]" bind:value={signer} data-demo="signer" />
							<button class="btn btn-primary" disabled={saving} onclick={finalize} data-demo="finalize"><Stamp size={14} /> 审核签发</button>
						{:else}
							<span class="text-[12px] text-ok">✓ 已由 {r.signed_by} 于 {r.signed_at} 签发</span>
							<button class="btn ml-auto" disabled={saving} onclick={reopen} data-demo="reopen"><Undo2 size={14} /> 撤回修改</button>
						{/if}
					</div>
					<div class="mt-3 text-[10.5px] text-dim">起草：{r.author} · 更新于 {r.updated_at.slice(0, 16).replace('T', ' ')} · <span class="text-amber/80">{r.disclaimer}</span></div>
				{:else}
					<div class="mt-6 flex flex-col items-center gap-3 rounded-md border border-dashed border-line p-6 text-center">
						<div class="text-[13px]">该检查尚无报告</div>
						<div class="text-[11.5px] text-dim">由 Vision Agent 基于分类、Grad-CAM 与相似病例证据起草，或使用规则模板快速生成。</div>
						<div class="flex gap-2">
							<button class="btn btn-primary" disabled={agentDrafting} onclick={agentDraft} data-demo="agent-draft">
								{#if agentDrafting}<LoaderCircle size={14} class="animate-spin" /> 智能体起草中…{:else}<BotMessageSquare size={14} /> Vision Agent 起草{/if}
							</button>
							<button class="btn" disabled={saving || agentDrafting} onclick={template} data-demo="template-draft"><Wand size={14} /> 规则模板</button>
							{#if !st.analysis}<button class="btn" onclick={() => goto('/')}><ScanEye size={14} /> 去分析</button>{/if}
						</div>
					</div>
				{/if}
			{/if}
		</div>
	</section>
</div>
