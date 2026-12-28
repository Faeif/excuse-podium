import { configDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    exclude: [...configDefaults.exclude, '**/e2e/**', '**/tests/integration/**'],
    // The merge gate runs everything at once, which makes a slow test out of a fast one.
    testTimeout: 20_000,
  },
})
