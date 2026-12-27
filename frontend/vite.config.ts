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
    environment: 'node',
    coverage: {
      provider: 'v8',
      // All source files count, not just the ones a test imports, so the number is honest.
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.ts', 'src/types.ts', 'src/main.tsx'],
      reporter: ['text', 'json-summary', 'html'],
    },
  },
})
