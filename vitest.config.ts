import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['apps/*/tests/**/*.test.ts'],
    exclude: [...configDefaults.exclude, '**/*.db.test.ts'],
    reporters: ['default', 'junit'],
    outputFile: { junit: 'reports/test-results/unit.xml' },
    coverage: {
      provider: 'v8',
      include: ['apps/api/src/app.ts'],
      reporter: ['text', 'html', 'lcov'],
      reportsDirectory: 'reports/coverage',
    },
  },
});
