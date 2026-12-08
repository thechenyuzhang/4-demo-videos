<script lang="ts">
	import { page } from '$app/state';
	import { ScanEye, ChartScatter, BotMessageSquare, FileText, FlaskConical, Layers } from '@lucide/svelte';

	const items = [
		{ href: '/', label: '工作站', en: 'VIEWER', icon: ScanEye, demo: 'nav-viewer' },
		{ href: '/explorer', label: '特征空间', en: 'EMBED', icon: ChartScatter, demo: 'nav-explorer' },
		{ href: '/agent', label: '智能体', en: 'AGENT', icon: BotMessageSquare, demo: 'nav-agent' },
		{ href: '/reports', label: '报告', en: 'REPORT', icon: FileText, demo: 'nav-reports' },
		{ href: '/models', label: '模型实验室', en: 'LAB', icon: FlaskConical, demo: 'nav-models' },
		{ href: '/batch', label: '批量分析', en: 'BATCH', icon: Layers, demo: 'nav-batch' }
	];
	const active = (href: string) => (href === '/' ? page.url.pathname === '/' : page.url.pathname.startsWith(href));
</script>

<nav class="flex w-[78px] shrink-0 flex-col items-center gap-1 py-3">
	{#each items as it (it.href)}
		{@const on = active(it.href)}
		<a
			href={it.href}
			data-demo={it.demo}
			class="group relative flex w-[64px] flex-col items-center gap-1 rounded-md py-2.5 transition-colors
				{on ? 'bg-cyan/10 text-cyan' : 'text-dim hover:bg-white/[0.03] hover:text-ink'}"
		>
			{#if on}
				<span class="absolute top-2 bottom-2 -left-[7px] w-[2px] rounded bg-cyan shadow-[0_0_10px_#22d3ee]"></span>
			{/if}
			<it.icon size={20} strokeWidth={1.6} class={on ? 'drop-shadow-[0_0_6px_rgba(34,211,238,0.8)]' : ''} />
			<span class="text-[11px] leading-none">{it.label}</span>
			<span class="num text-[8.5px] leading-none tracking-[0.15em] opacity-60">{it.en}</span>
		</a>
	{/each}
	<div class="mt-auto flex flex-col items-center gap-1 text-[9px] text-dim">
		<span class="num tracking-widest">v1.0</span>
	</div>
</nav>
