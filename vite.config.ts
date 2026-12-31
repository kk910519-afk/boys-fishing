import { defineConfig } from 'vitest/config'
// base './' : GitHub Pages 하위 경로에서도 그대로 동작한다
export default defineConfig({ base: './', build: { target: 'es2022', assetsInlineLimit: 0 }, test: { include: ['tests/**/*.test.ts'], environment: 'node' } })
