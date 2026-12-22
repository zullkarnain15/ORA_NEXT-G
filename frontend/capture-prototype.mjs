import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const output = resolve('../docs/design/screenshots/local');
await mkdir(output, { recursive: true });
const browser = await chromium.launch();
try {
  for (const width of [375, 768, 1024, 1440]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      deviceScaleFactor: 1,
    });
    for (const screen of [
      'login',
      'home',
      'quest',
      'run',
      'guild',
      'profile',
    ]) {
      await page.goto(`http://127.0.0.1:15173/prototype/${screen}`);
      await page.waitForLoadState('networkidle');
      const overflow = await page.evaluate(
        () =>
          globalThis.document.documentElement.scrollWidth >
          globalThis.innerWidth,
      );
      if (overflow) throw new Error(`${screen} overflows at ${width}px`);
      await page.screenshot({
        path: resolve(output, `${screen}-${width}.png`),
        fullPage: true,
      });
    }
    await page.close();
  }
} finally {
  await browser.close();
}
