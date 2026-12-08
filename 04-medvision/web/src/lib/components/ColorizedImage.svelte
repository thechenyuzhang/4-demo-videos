<script lang="ts">
	import { colorize, loadImage } from '#lib/colormap.ts';

	interface Props {
		src: string;
		cmap: string;
		class?: string;
		alt?: string;
	}
	let { src, cmap, class: klass = '', alt = '' }: Props = $props();
	let url = $state<string | null>(null);

	$effect(() => {
		const s = src;
		const m = cmap;
		let cancelled = false;
		loadImage(s).then((img) => {
			if (!cancelled) url = colorize(img, m).toDataURL();
		});
		return () => {
			cancelled = true;
		};
	});
</script>

{#if url}
	<img src={url} {alt} class={klass} style="image-rendering: pixelated" />
{:else}
	<div class="skeleton {klass}"></div>
{/if}
