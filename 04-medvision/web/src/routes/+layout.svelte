<script lang="ts">
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import { onMount } from 'svelte';
	import type { LayoutProps } from './$types';
	import { app } from '#lib/state.svelte.ts';
	import TopBar from '#lib/components/TopBar.svelte';
	import NavRail from '#lib/components/NavRail.svelte';
	import Toasts from '#lib/components/Toasts.svelte';

	let { children }: LayoutProps = $props();

	onMount(() => {
		app.init();
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<div class="flex h-screen w-screen flex-col">
	<TopBar />
	<div class="flex min-h-0 flex-1">
		<NavRail />
		<main class="relative min-h-0 min-w-0 flex-1 p-3 pl-0">
			{#if app.ready}
				{@render children()}
			{:else}
				<div class="grid h-full place-items-center">
					<div class="flex flex-col items-center gap-3 text-mute">
						<div class="relative h-14 w-14">
							<div class="absolute inset-0 rounded-full border border-cyan/40 animate-pulse-ring"></div>
							<div class="absolute inset-3 rounded-full border border-cyan/70"></div>
						</div>
						<span class="num text-xs tracking-[0.3em]">INITIALIZING WORKSTATION</span>
					</div>
				</div>
			{/if}
		</main>
	</div>
	<Toasts />
</div>
