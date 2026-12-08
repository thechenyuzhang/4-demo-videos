import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

const API = process.env.MEDVISION_API ?? 'http://127.0.0.1:4401';
const proxy = { '/api': { target: API, changeOrigin: true } };

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// The workstation is a client-rendered SPA served next to the FastAPI backend.
			adapter: adapter({ fallback: '200.html' })
		})
	],
	server: { port: 4400, strictPort: true, host: '127.0.0.1', proxy },
	preview: { port: 4400, strictPort: true, host: '127.0.0.1', proxy }
});
