import { defineConfig } from '@playwright/test';

const useEdge = process.env.EVENITY_BROWSER === 'msedge';

export default defineConfig({
  testDir: './tests/e2e',
  outputDir: 'reports/test-results/playwright-artifacts',
  reporter: [
    ['list'],
    ['junit', { outputFile: 'reports/test-results/browser.xml' }],
  ],
  workers: 1,
  retries: 0,
  timeout: 90_000,
  use: {
    browserName: 'chromium',
    ...(useEdge ? { channel: 'msedge' as const } : {}),
    timezoneId: 'Asia/Kolkata',
    viewport: { width: 1440, height: 1000 },
    launchOptions: { args: ['--disable-webgl'] },
    screenshot: 'only-on-failure',
  },
});
