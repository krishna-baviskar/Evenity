import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    testTimeout: 30_000,
    include: ['apps/*/tests/**/*.test.{ts,tsx}'],
    exclude: [...configDefaults.exclude, '**/*.db.test.ts'],
    reporters: ['default', 'junit'],
    outputFile: { junit: 'reports/test-results/unit.xml' },
  },
});
