import { Buffer } from 'node:buffer';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { argv, env } from 'node:process';
import { URL } from 'node:url';
import { chromium } from 'playwright';

// Source photographs and their credits are listed in public/cinema/credits.txt.
const [sunsetPath, fogPath] = argv.slice(2);
if (!sunsetPath || !fogPath)
  throw new Error('Pass the local sunset and fog JPEGs, in that order.');
const browser = await chromium.launch(
  env.EVENITY_BROWSER === 'msedge' ? { channel: 'msedge' } : {},
);
try {
  const page = await browser.newPage();
  const out = new URL('../apps/web/public/cinema/', import.meta.url);
  await mkdir(out, { recursive: true });
  for (const [file, name, night] of [
    [sunsetPath, 'tidal-crossing', false],
    [fogPath, 'fog-crossing', true],
  ]) {
    const source = await readFile(file);
    const baked = await page.evaluate(
      async ({ base64, night }) => {
        const bitmap = new globalThis.Image();
        bitmap.src = 'data:image/jpeg;base64,' + base64;
        await bitmap.decode();
        const canvas = globalThis.document.createElement('canvas');
        canvas.width = 1600;
        canvas.height = 648;
        const ctx = canvas.getContext('2d');
        const h = (bitmap.width * canvas.height) / canvas.width;
        const y = (bitmap.height - h) * (night ? 0.51 : 0.52);
        ctx.drawImage(
          bitmap,
          0,
          y,
          bitmap.width,
          h,
          0,
          0,
          canvas.width,
          canvas.height,
        );
        const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const pixels = frame.data;
        for (let i = 0; i < pixels.length; i += 4) {
          const l =
            pixels[i] * 0.25 + pixels[i + 1] * 0.6 + pixels[i + 2] * 0.15;
          const saturation = night ? 0.58 : 0.95;
          for (let c = 0; c < 3; c++) {
            const v = l + (pixels[i + c] - l) * saturation;
            const shade = 1 - v / 255;
            const shift = night ? [-7, 6, 4] : [-4, 3, 6];
            pixels[i + c] = v + shift[c] * shade;
          }
        }
        ctx.putImageData(frame, 0, 0);
        return canvas.toDataURL('image/webp', 0.92).split(',')[1];
      },
      { base64: source.toString('base64'), night },
    );
    await writeFile(new URL(name + '.webp', out), Buffer.from(baked, 'base64'));
  }
} finally {
  await browser.close();
}
