import { defineConfig } from 'vite'
import solid from 'vite-plugin-solid'
import { tablerIcons } from '../src/vite.ts'

export default defineConfig({
	root: 'examples',
	// Relative asset URLs, so the build works under the GitHub Pages subpath
	base: './',
	server: { port: 5175 },
	plugins: [tablerIcons(), solid()],
})
