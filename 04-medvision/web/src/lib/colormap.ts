// Mirrors medvision/imaging.py COLORMAPS so server-side overlays and the canvas agree.
const ANCHORS: Record<string, [number, number, number][]> = {
	inferno: [
		[0, 0, 4],
		[40, 11, 84],
		[101, 21, 110],
		[159, 42, 99],
		[212, 72, 66],
		[245, 125, 21],
		[250, 193, 39],
		[252, 255, 164]
	],
	jet: [
		[0, 0, 131],
		[0, 60, 170],
		[5, 255, 255],
		[255, 255, 0],
		[250, 0, 0],
		[128, 0, 0]
	],
	cyan: [
		[5, 7, 13],
		[8, 51, 68],
		[14, 116, 144],
		[34, 211, 238],
		[165, 243, 252],
		[255, 255, 255]
	]
};

const cache = new Map<string, Uint8ClampedArray>();

export function lut(name: string): Uint8ClampedArray {
	const hit = cache.get(name);
	if (hit) return hit;
	const a = ANCHORS[name] ?? ANCHORS.inferno;
	const out = new Uint8ClampedArray(256 * 3);
	for (let i = 0; i < 256; i++) {
		const t = (i / 255) * (a.length - 1);
		const k = Math.min(Math.floor(t), a.length - 2);
		const f = t - k;
		for (let c = 0; c < 3; c++) out[i * 3 + c] = a[k][c] + (a[k + 1][c] - a[k][c]) * f;
	}
	cache.set(name, out);
	return out;
}

export function gradientCss(name: string): string {
	const a = ANCHORS[name] ?? ANCHORS.inferno;
	return `linear-gradient(90deg, ${a.map((c, i) => `rgb(${c.join(' ')}) ${((i / (a.length - 1)) * 100).toFixed(0)}%`).join(', ')})`;
}

const imgCache = new Map<string, Promise<HTMLImageElement>>();

export function loadImage(src: string): Promise<HTMLImageElement> {
	const hit = imgCache.get(src);
	if (hit) return hit;
	const p = new Promise<HTMLImageElement>((resolve, reject) => {
		const img = new Image();
		img.decoding = 'async';
		img.onload = () => resolve(img);
		img.onerror = () => {
			imgCache.delete(src);
			reject(new Error(`无法加载图像 ${src}`));
		};
		img.src = src;
	});
	imgCache.set(src, p);
	return p;
}

/** Colourise a greyscale image into a canvas. `alpha` mode makes low values transparent (for heatmaps). */
export function colorize(
	img: HTMLImageElement,
	cmap: string,
	opts: { alpha?: boolean; gain?: number } = {}
): HTMLCanvasElement {
	const c = document.createElement('canvas');
	c.width = img.naturalWidth;
	c.height = img.naturalHeight;
	const ctx = c.getContext('2d', { willReadFrequently: true })!;
	ctx.drawImage(img, 0, 0);
	const data = ctx.getImageData(0, 0, c.width, c.height);
	const px = data.data;
	const l = lut(cmap);
	const gain = opts.gain ?? 1.5;
	for (let i = 0; i < px.length; i += 4) {
		const v = px[i];
		px[i] = l[v * 3];
		px[i + 1] = l[v * 3 + 1];
		px[i + 2] = l[v * 3 + 2];
		px[i + 3] = opts.alpha ? Math.min(255, v * gain) : 255;
	}
	ctx.putImageData(data, 0, 0);
	return c;
}
