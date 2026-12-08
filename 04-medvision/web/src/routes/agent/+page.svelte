<script lang="ts">
	import { goto } from '$app/navigation';
	import { tick } from 'svelte';
	import {
		BotMessageSquare,
		Send,
		LoaderCircle,
		CircleCheck,
		Wrench,
		Trash,
		Sparkles,
		ChevronRight,
		FileText,
		BrainCircuit,
		TriangleExclamationPoint
	} from '@lucide/svelte';
	import ReportCard from '#lib/components/ReportCard.svelte';
	import { api, streamSSE } from '#lib/api.ts';
	import { app, fmtPct, TASK_SHORT } from '#lib/state.svelte.ts';
	import type { ChatTurn, Report, ToolTrace } from '#lib/types.ts';

	const st = $derived(app.current);
	const a = $derived(st?.analysis ?? null);
	let turns = $state<ChatTurn[]>([]);
	let input = $state('');
	let busy = $state(false);
	let compareId = $state<string>('');
	let scroller: HTMLDivElement;
	let expanded = $state<Record<string, boolean>>({});
	let loadedFor = '';
	let controller: AbortController | null = null;

	const prompts = [
		'这张片子有什么异常？',
		'这个模型可靠吗？测试集表现如何？',
		'检索相似病例，并说明它们支持什么结论',
		'与另一项同模态检查对比，有什么变化？',
		'请生成结构化报告'
	];

	const TOOLS = [
		{ name: 'classify_image', desc: '模态路由 + 专科 CNN 分类' },
		{ name: 'explain_with_gradcam', desc: 'Grad-CAM 显著区域（位置/面积/形态）' },
		{ name: 'find_similar_cases', desc: '特征空间余弦检索 Top-K' },
		{ name: 'get_model_card', desc: '准确率 / AUC / 召回率 / 延迟' },
		{ name: 'compare_studies', desc: '两项检查特征与判读对比' },
		{ name: 'list_studies', desc: '列出工作列表中的检查' },
		{ name: 'draft_report', desc: '结构化报告（类型约束输出）' }
	];

	const others = $derived(app.studies.filter((s) => s.id !== st?.id && s.analysis));

	$effect(() => {
		const id = st?.id;
		if (!id || id === loadedFor) return;
		loadedFor = id;
		turns = [];
		compareId = '';
		api
			.history(id)
			.then(async (h) => {
				turns = h;
				await tick();
				scrollDown();
			})
			.catch((e) => app.error(e));
	});

	function scrollDown() {
		scroller?.scrollTo({ top: scroller.scrollHeight, behavior: 'smooth' });
	}

	async function send(text = input) {
		const msg = text.trim();
		if (!msg || !st || busy) return;
		input = '';
		busy = true;
		turns.push({ role: 'user', text: msg });
		turns.push({ role: 'assistant', text: '', tools: [], report: null, streaming: true });
		const asst = turns[turns.length - 1];
		await tick();
		scrollDown();
		controller = new AbortController();
		try {
			const events = await streamSSE<Record<string, unknown>>(
				'/api/agent/chat',
				{
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ study_id: st.id, message: msg, compare_id: compareId || null })
				},
				controller.signal
			);
			for await (const ev of events) {
				switch (ev.type) {
					case 'text':
						asst.text += ev.delta as string;
						break;
					case 'tool_call':
						asst.tools!.push({ id: ev.id as string, name: ev.name as string, args: ev.args as Record<string, unknown>, status: 'running' });
						break;
					case 'tool_result': {
						const t = asst.tools!.find((x) => x.id === ev.id);
						if (t) Object.assign(t, { status: 'done', ms: ev.ms, summary: ev.summary, content: ev.content });
						break;
					}
					case 'report':
						asst.report = ev.report as Report;
						app.refreshStudies();
						break;
					case 'error':
						asst.error = ev.message as string;
						app.toast('error', ev.message as string, 7000);
						break;
					case 'done':
						asst.ms = ev.ms as number;
						break;
				}
				scrollDown();
			}
		} catch (e) {
			if ((e as Error).name !== 'AbortError') {
				asst.error = (e as Error).message;
				app.error(e);
			}
		} finally {
			asst.streaming = false;
			busy = false;
			controller = null;
			app.refreshStudies();
		}
	}

	async function clearChat() {
		if (!st) return;
		await api.clearHistory(st.id);
		turns = [];
	}

	function fmt(text: string): string {
		// the model ends every text segment with the disclaimer; show it once, at the end
		const disclaimer = /\s*仅供科研教学演示，?非临床诊断。?\s*/g;
		const hits = text.match(disclaimer)?.length ?? 0;
		if (hits > 1)
			text = `${text.replace(disclaimer, '\n\n').replace(/\n{3,}/g, '\n\n').trim()}\n\n仅供科研教学演示，非临床诊断。`;
		const esc = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
		return esc
			.replace(/\*\*(.+?)\*\*/g, '<b class="text-ink">$1</b>')
			.replace(/(仅供科研教学演示，?非临床诊断。?)/g, '<span class="text-amber/90">$1</span>')
			.replace(/\n/g, '<br/>');
	}

	function argStr(t: ToolTrace) {
		const s = JSON.stringify(t.args ?? {});
		return s === '{}' ? '()' : `(${s.slice(1, -1).replace(/"/g, '')})`;
	}

	type Probs = { probabilities?: Record<string, number> };
</script>

<div class="grid h-full grid-cols-[300px_minmax(0,1fr)_280px] gap-3">
	<!-- context -->
	<section class="panel flex min-h-0 flex-col">
		<div class="panel-title border-b border-line px-4 py-2.5"><b>当前检查</b> CONTEXT</div>
		<div class="min-h-0 flex-1 overflow-y-auto p-4">
			{#if st}
				<div class="relative overflow-hidden rounded-md border border-line bg-black">
					<img src={st.image_url} alt="" class="aspect-square w-full object-contain" />
					{#if a}
						<img src={a.artifacts.cam_overlay} alt="" class="absolute inset-0 aspect-square w-full object-contain opacity-0 transition-opacity duration-300 hover:opacity-100" />
						<span class="pointer-events-none absolute right-1.5 bottom-1.5 chip bg-void/80 text-[9.5px]">悬停查看 Grad-CAM</span>
					{/if}
				</div>
				<div class="mt-3 text-[12px] leading-relaxed">
					<div class="flex items-center gap-2"><span class="num text-cyan">{st.id}</span><span class="num text-dim">{st.accession}</span></div>
					<div class="text-mute">{st.patient.id} · {st.patient.sex} · {st.patient.age}</div>
					{#if a}
						<div class="mt-1">{a.modality_zh} · AI 判读 <b class="sev-{a.top.severity}">{a.top.zh}</b> <span class="num">{fmtPct(a.top.prob)}</span></div>
					{:else}
						<div class="mt-1 text-amber">尚未分析 — 智能体会自动调用模型</div>
					{/if}
				</div>
				<div class="mt-4">
					<div class="kpi-label mb-1.5">对比对象（compare_studies）</div>
					<select class="field num text-[12px]" bind:value={compareId} data-demo="compare-select">
						<option value="">自动选择最近同模态检查</option>
						{#each others as o (o.id)}
							<option value={o.id}>{o.id} · {TASK_SHORT[o.analysis!.task]} · {o.analysis!.top.zh}</option>
						{/each}
					</select>
				</div>
				<div class="mt-4">
					<div class="kpi-label mb-1.5">快捷提问</div>
					<div class="flex flex-col gap-1.5">
						{#each prompts as p, i (p)}
							<button class="btn !h-auto justify-start py-1.5 text-left text-[12px]" disabled={busy} onclick={() => send(p)} data-demo="prompt-{i}">
								<Sparkles size={13} class="shrink-0 text-cyan" />{p}
							</button>
						{/each}
					</div>
				</div>
			{:else}
				<div class="mt-10 text-center text-dim">请先在工作站选择影像</div>
			{/if}
		</div>
	</section>

	<!-- chat -->
	<section class="panel flex min-h-0 flex-col">
		<div class="flex items-center gap-3 border-b border-line px-4 py-2.5">
			<div class="panel-title"><b>Vision Agent</b> PYDANTIC AI · TOOL CALLING</div>
			<span class="chip text-teal">{app.health?.ollama.model ?? 'qwen3:4b-instruct-8k'} · Ollama 本地</span>
			<button class="icon-btn ml-auto" title="清空对话" onclick={clearChat} disabled={busy} data-demo="chat-clear"><Trash size={15} /></button>
		</div>
		<div bind:this={scroller} class="min-h-0 flex-1 overflow-y-auto px-5 py-4" data-demo="chat-log" data-state={busy ? 'streaming' : 'done'} data-turns={turns.length}>
			{#if !turns.length}
				<div class="mx-auto mt-16 flex max-w-[460px] flex-col items-center gap-3 text-center">
					<div class="relative grid h-16 w-16 place-items-center rounded-full border border-cyan/40 bg-cyan/5">
						<BrainCircuit size={28} class="text-cyan" />
						<div class="absolute inset-0 rounded-full border border-cyan/40 animate-pulse-ring"></div>
					</div>
					<div class="text-[15px]">向智能体提问当前检查</div>
					<div class="text-[12px] leading-relaxed text-dim">
						智能体运行在本地 Ollama（qwen3:4b-instruct-8k），通过 Pydantic AI 调用影像模型工具：分类、Grad-CAM、相似病例检索、模型卡与报告起草。工具调用全过程实时可见。
					</div>
				</div>
			{/if}
			{#each turns as t, ti (ti)}
				{#if t.role === 'user'}
					<div class="mb-4 flex justify-end animate-rise">
						<div class="max-w-[75%] rounded-lg rounded-br-sm border border-cyan/30 bg-cyan/10 px-3.5 py-2 text-[13px]">{t.text}</div>
					</div>
				{:else}
					<div class="mb-6 flex gap-3 animate-rise">
						<div class="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-cyan/40 bg-cyan/10 text-cyan"><BotMessageSquare size={16} /></div>
						<div class="min-w-0 flex-1">
							{#if t.tools?.length}
								<div class="mb-3 overflow-hidden rounded-md border border-line bg-black/25" data-demo="tool-trace">
									<div class="flex items-center gap-2 border-b border-line px-3 py-1.5 kpi-label"><Wrench size={11} /> 工具调用轨迹 · {t.tools.length} calls</div>
									{#each t.tools as tool (tool.id)}
										<div class="border-b border-white/[0.04] last:border-0">
											<button class="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-white/[0.02]" onclick={() => (expanded[tool.id] = !expanded[tool.id])} data-demo="tool-{tool.name}">
												{#if tool.status === 'running'}
													<LoaderCircle size={13} class="animate-spin text-cyan" />
												{:else}
													<CircleCheck size={13} class="text-ok" />
												{/if}
												<span class="num text-[12px] text-cyan">{tool.name}</span>
												<span class="num truncate text-[11px] text-dim">{argStr(tool)}</span>
												<ChevronRight size={12} class="ml-auto shrink-0 text-dim transition {expanded[tool.id] ? 'rotate-90' : ''}" />
												{#if tool.ms != null}<span class="num shrink-0 text-[10.5px] text-dim">{tool.ms} ms</span>{/if}
											</button>
											{#if tool.summary}
												<div class="px-3 pb-1.5 pl-[30px] text-[11.5px] text-mute">→ {tool.summary}</div>
											{/if}
											{#if tool.name === 'classify_image' && (tool.content as Probs)?.probabilities}
												<div class="flex flex-wrap gap-1.5 px-3 pb-2 pl-[30px]">
													{#each Object.entries((tool.content as Probs).probabilities ?? {}).sort((x, y) => y[1] - x[1]).slice(0, 4) as [k, v] (k)}
														<span class="chip"><span class="font-sans text-ink">{k}</span> {(v * 100).toFixed(1)}%</span>
													{/each}
												</div>
											{/if}
											{#if tool.name === 'explain_with_gradcam' && tool.status === 'done' && a}
												<div class="flex gap-2 px-3 pb-2 pl-[30px]">
													<img src={a.artifacts.cam_overlay} alt="Grad-CAM" class="h-20 w-20 rounded-sm border border-line object-cover" />
												</div>
											{/if}
											{#if tool.name === 'find_similar_cases' && tool.status === 'done' && a}
												<div class="flex gap-1.5 px-3 pb-2 pl-[30px]">
													{#each a.neighbors.slice(0, Number((tool.args?.k as number) ?? 5)) as n (n.case)}
														<div class="text-center">
															<img src="/api/tasks/{a.task}/cases/{n.case}.png" alt="" class="h-14 w-14 rounded-sm border border-line bg-black object-cover" />
															<div class="num text-[9.5px] text-dim">{n.similarity.toFixed(2)}</div>
														</div>
													{/each}
												</div>
											{/if}
											{#if expanded[tool.id]}
												<pre class="mx-3 mb-2 max-h-56 overflow-auto rounded-sm bg-black/40 p-2 num text-[10.5px] leading-relaxed text-mute">{JSON.stringify(tool.content ?? tool.args, null, 2)}</pre>
											{/if}
										</div>
									{/each}
								</div>
							{/if}
							{#if t.text || t.streaming}
								<div class="text-[13.5px] leading-[1.75] text-ink/90" data-demo="agent-answer">
									{@html fmt(t.text)}{#if t.streaming}<span class="ml-0.5 inline-block h-4 w-[7px] translate-y-[3px] bg-cyan animate-blink"></span>{/if}
								</div>
							{/if}
							{#if t.error}
								<div class="mt-2 flex items-center gap-2 rounded-md border border-crit/40 bg-crit/10 px-3 py-2 text-[12px] text-crit">
									<TriangleExclamationPoint size={14} /> {t.error}
								</div>
							{/if}
							{#if t.report}
								<div class="mt-3">
									<ReportCard report={t.report} />
									<div class="mt-2 flex gap-2">
										<button class="btn" onclick={() => goto('/reports')} data-demo="open-report"><FileText size={14} /> 在报告中心编辑 / 导出</button>
									</div>
								</div>
							{/if}
							{#if t.ms && !t.streaming}<div class="mt-1.5 num text-[10px] text-dim">{(t.ms / 1000).toFixed(1)} s · {t.tools?.length ?? 0} tool calls</div>{/if}
						</div>
					</div>
				{/if}
			{/each}
		</div>
		<div class="border-t border-line p-3">
			<form
				class="flex items-end gap-2"
				onsubmit={(e) => {
					e.preventDefault();
					send();
				}}
			>
				<textarea
					class="field min-h-[44px] flex-1 resize-none text-[13px]"
					rows="1"
					placeholder={st ? `就 ${st.id} 提问，例如：这张片子有什么异常？` : '请先选择检查'}
					bind:value={input}
					disabled={!st || busy}
					onkeydown={(e) => {
						if (e.key === 'Enter' && !e.shiftKey) {
							e.preventDefault();
							send();
						}
					}}
					data-demo="chat-input"
				></textarea>
				<button class="btn btn-primary h-[44px] px-4" disabled={!st || busy || !input.trim()} data-demo="chat-send">
					{#if busy}<LoaderCircle size={16} class="animate-spin" />{:else}<Send size={16} />{/if}
				</button>
			</form>
			<div class="mt-1.5 text-center text-[10.5px] text-amber/70">⚠ 仅供科研教学演示，非临床诊断 · AI 输出需由具备资质的医师复核</div>
		</div>
	</section>

	<!-- tools -->
	<section class="panel flex min-h-0 flex-col">
		<div class="panel-title border-b border-line px-4 py-2.5"><b>工具箱</b> TYPED TOOLS</div>
		<div class="min-h-0 flex-1 overflow-y-auto p-4">
			<div class="flex flex-col gap-2">
				{#each TOOLS as tool (tool.name)}
					{@const used = turns.some((t) => t.tools?.some((x) => x.name === tool.name))}
					<div class="rounded-md border px-3 py-2 transition {used ? 'border-cyan/40 bg-cyan/[0.05]' : 'border-line'}">
						<div class="num text-[11.5px] {used ? 'text-cyan' : 'text-ink'}">{tool.name}()</div>
						<div class="text-[11px] text-dim">{tool.desc}</div>
					</div>
				{/each}
			</div>
			<div class="mt-5 rounded-md border border-line bg-black/20 p-3 text-[11px] leading-relaxed text-dim">
				<div class="kpi-label mb-1">架构</div>
				Pydantic AI Agent → OpenAI 兼容接口 → 本地 Ollama。工具参数与返回值均为类型化 Python 函数；报告由 <span class="num text-mute">NativeOutput(ReportDraft)</span> 约束为 JSON Schema 结构化输出，并经 SSE 实时推送工具事件与 token。
			</div>
		</div>
	</section>
</div>
