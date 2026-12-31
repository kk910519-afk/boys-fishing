import { defineConfig } from 'vitest/config'
// base './' : GitHub Pages 하위 경로에서도 그대로 동작한다
export default defineConfig({ base: './', build: { target: 'es2022', assetsInlineLimit: 0, rollupOptions: { output: { assetFileNames: a => /\.mjs$/.test(a.names?.[0] ?? '') ? 'assets/[name]-[hash].js' : 'assets/[name]-[hash][extname]' } } }, test: { include: ['tests/**/*.test.ts'], environment: 'node' } })
