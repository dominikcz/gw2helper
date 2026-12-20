import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';
import pkg from './package.json' with { type: 'json' };
import ViteYaml from '@modyfi/vite-plugin-yaml';
import { searchForWorkspaceRoot } from 'vite';

const isVitest = process.env.VITEST === 'true';
const settingsPath = resolve(process.cwd(), 'gw2helper_settings.json');

export default defineConfig({
	build: {
		target: 'esnext',
	},
	plugins: [
		sveltekit({
			adapter: adapter({
				fallback: '404.html',
				pages: 'build',
			}),
			preprocess: vitePreprocess({ script: true }),
			paths: {
				base: isVitest ? '' : '/gw2helper',
			},
		}),
		ViteYaml(),
		{
			name: 'serve-root-settings-in-dev',
			configureServer(server) {
				server.middlewares.use('/gw2helper_settings.json', (_request, response) => {
					response.setHeader('Content-Type', 'application/json; charset=utf-8');
					response.end(readFileSync(settingsPath));
				});
			},
		},
	],
	test: {
		expect: { requireAssertions: true },
		projects: [
			{
				extends: './vite.config.ts',
				test: {
					name: 'client',
					browser: {
						enabled: true,
						provider: playwright(),
						instances: [{ browser: 'chromium', headless: true }],
					},
					include: ['src/lib/components/**/*.{test,spec}.{js,ts}'],
					setupFiles: ['src/test/setup-i18n.ts', 'src/test/setup-testing-library.ts'],
					exclude: ['src/lib/server/**'],
				},
			},
			{
				extends: './vite.config.ts',
				test: {
					name: 'server',
					environment: 'node',
					include: ['src/**/*.{test,spec}.{js,ts}'],
					exclude: ['src/lib/components/**/*.{test,spec}.{js,ts}'],
					setupFiles: ['src/test/setup-i18n.ts'],
				},
			},
		],
	},
	define: {
		__NAME__: `"${pkg.name}"`,
		__VERSION__: `"${pkg.version}"`
	},
	css: {
		preprocessorOptions: {}
	},
	server: {
		fs: {
			allow: [
				searchForWorkspaceRoot(process.cwd()),
				'/gw2helper_settings.json',
			],
		},
	},
});
