import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['apps/*/tests/**/*.test.ts'],
    hookTimeout: 120_000,
    reporters: ['default', 'junit'],
    outputFile: { junit: 'reports/test-results/combined.xml' },
    coverage: {
      provider: 'v8',
      include: ['apps/api/src/**/*.ts'],
      exclude: ['**/generated/**'],
      reportsDirectory: 'reports/coverage',
      reporter: ['text', 'json-summary', 'html', 'lcov'],
    },
  },
});
