import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    testTimeout: 30_000,
    include: ['apps/*/tests/**/*.test.{ts,tsx}'],
    hookTimeout: 120_000,
    reporters: ['default', 'junit'],
    outputFile: { junit: 'reports/test-results/combined.xml' },
    coverage: {
      provider: 'v8',
      include: ['apps/api/src/**/*.ts', 'apps/web/src/**/*.{ts,tsx}'],
      exclude: ['**/generated/**'],
      reportsDirectory: 'reports/coverage',
      reporter: ['text', 'json-summary', 'html', 'lcov'],
    },
  },
});
