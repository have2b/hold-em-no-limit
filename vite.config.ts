import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

// The SPA lives in web/ and builds to dist/, which the Worker serves as static assets.
// In dev, `bun run dev:worker` runs the Worker + Durable Object on :8787 and Vite proxies /ws to it.
export default defineConfig({
	root: 'web',
	publicDir: 'public',
	plugins: [
		tailwindcss(),
		svelte({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			}
		})
	],
	build: { outDir: '../dist', emptyOutDir: true },
	server: {
		proxy: { '/ws': { target: 'ws://localhost:8787', ws: true } }
	}
});
