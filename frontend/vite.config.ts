/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    // host: true lets phones on the same Wi-Fi open the dev server.
    host: true,
    proxy: {
      '/api': 'http://127.0.0.1:8000',
    },
  },
  test: {
    // Two projects, like the backend's unit/integration split:
    //   unit:       pure logic (*.test.ts) in plain Node, fast, no browser APIs.
    //   components: React components (*.test.tsx) rendered into jsdom, a simulated browser DOM.
    projects: [
      {
        extends: true,
        test: { name: 'unit', environment: 'node', include: ['src/**/*.test.ts'] },
      },
      {
        extends: true,
        test: {
          name: 'components',
          environment: 'jsdom',
          include: ['src/**/*.test.tsx'],
          setupFiles: ['src/test/setup.ts'],
        },
      },
    ],
    coverage: {
      provider: 'v8',
      // All source files count, not just the ones a test imports, so the number is honest.
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**', 'src/types.ts', 'src/main.tsx'],
      reporter: ['text', 'json-summary', 'html'],
      // `npm run coverage` (and so CI) fails if any total drops below its floor. Each floor sits
      // about 3 points under the coverage measured when it was set (2026-12-27: statements 91.7,
      // branches 87.4, functions 90.1, lines 92.0), so small refactors don't trip it but a
      // feature merged without tests does. Raise the floors as coverage grows; don't lower them
      // to get a pull request through.
      thresholds: {
        statements: 89,
        branches: 84,
        functions: 87,
        lines: 89,
      },
    },
  },
})
