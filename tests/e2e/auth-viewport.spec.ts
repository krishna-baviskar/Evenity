import { test, expect } from './system.ts';

test('login and signup fit the viewport with their controls visible', async ({
  page,
  system,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const path of ['/register', '/login']) {
    await page.goto(system.base + path);
    for (const [width, height] of [
      [390, 844],
      [320, 568],
      [844, 390],
      [1366, 768],
      [1536, 696],
      [1440, 900],
    ]) {
      await page.setViewportSize({ width: width!, height: height! });
      await expect(
        page.locator('.auth-fields button[type="submit"]'),
      ).toBeInViewport({ ratio: 1 });
      await expect(page.locator('.auth-column footer')).toBeInViewport({
        ratio: 1,
      });
      const overflow = await page
        .locator('.auth-page')
        .evaluate((el) =>
          Math.max(
            el.scrollHeight - el.clientHeight,
            el.scrollWidth - el.clientWidth,
            document.documentElement.scrollHeight - innerHeight,
          ),
        );
      expect(
        overflow,
        path + ' at ' + width + 'x' + height,
      ).toBeLessThanOrEqual(1);
    }
  }
});
