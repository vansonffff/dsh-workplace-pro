import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['tests/**/*.spec.{ts,tsx}'],
  },
  resolve: {
    alias: [
      {
        find: /^@deepseek-ai\/dsh-client-ui-primitives\/client$/,
        replacement: fileURLToPath(new URL('./tests/fixtures/ui-primitives.ts', import.meta.url)),
      },
    ],
    dedupe: ['react', 'react-dom'],
  },
})
