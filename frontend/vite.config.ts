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
    },
  },
})
