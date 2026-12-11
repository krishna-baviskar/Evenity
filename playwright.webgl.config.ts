import { defineConfig } from '@playwright/test';

const useEdge = process.env.EVENITY_BROWSER === 'msedge';
const captureMedia = process.env.EVENITY_CAPTURE_PHASE7 === '1';

export default defineConfig({
  testDir: './tests/webgl-e2e',
  outputDir: 'reports/test-results/playwright-webgl-artifacts',
  reporter: [
    ['list'],
    ['junit', { outputFile: 'reports/test-results/browser-webgl.xml' }],
  ],
  workers: 1,
  retries: 0,
  timeout: 120_000,
  use: {
    browserName: 'chromium',
    ...(useEdge ? { channel: 'msedge' as const } : {}),
    timezoneId: 'Asia/Kolkata',
    viewport: { width: 1440, height: 1000 },
    video: captureMedia
      ? { mode: 'on', size: { width: 1280, height: 800 } }
      : 'off',
    launchOptions: {
      args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle'],
    },
    screenshot: 'only-on-failure',
  },
});
