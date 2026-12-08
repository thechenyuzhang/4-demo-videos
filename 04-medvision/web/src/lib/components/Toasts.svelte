<script lang="ts">
	import { app } from '#lib/state.svelte.ts';
	import { fly } from 'svelte/transition';

	const tone = {
		info: 'border-cyan/40 text-cyan',
		ok: 'border-ok/40 text-ok',
		warn: 'border-amber/50 text-amber',
		error: 'border-crit/50 text-crit'
	} as const;
	const label = { info: 'INFO', ok: 'OK', warn: 'WARN', error: 'ERROR' } as const;
</script>

<div class="pointer-events-none fixed right-4 bottom-4 z-50 flex w-[380px] flex-col gap-2" data-demo="toasts">
	{#each app.toasts as t (t.id)}
		<div
			transition:fly={{ x: 30, duration: 220 }}
			class="pointer-events-auto panel flex items-start gap-3 px-3 py-2.5 shadow-2xl {tone[t.kind]}"
			role="status"
		>
			<span class="num mt-[1px] text-[10px] tracking-widest">{label[t.kind]}</span>
			<span class="text-[12.5px] text-ink">{t.text}</span>
		</div>
	{/each}
</div>
