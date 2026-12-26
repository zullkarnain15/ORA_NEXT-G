/* global Image, document */
import { Buffer } from 'node:buffer';
import { URL } from 'node:url';
import { chromium } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';

// Source rectangles surround the closed eyes in idle pose 03. Destination
// coordinates align them with the eyes in pose 01 (256 x 342 atlas cells).
const eyes = {
  'adventure-runner': [130, 92, 53, 18, 130, 87],
  'crimson-guardian': [114, 91, 53, 17, 130, 90],
  'novice-adventurer': [101, 92, 53, 20, 129, 87],
  'orathian-champion': [122, 94, 47, 17, 122, 89],
};
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  for (const [id, rect] of Object.entries(eyes)) {
    const source = await readFile(new URL(`../_design/ora-animation-v2/atlases/${id}.png`, import.meta.url));
    const output = await page.evaluate(async ({ png, rect }) => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + png;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      ctx.clearRect(512, 0, 256, 342);
      ctx.drawImage(img, 0, 0, 256, 342, 512, 0, 256, 342);
      const [x,y,w,h,dx,dy] = rect;
      ctx.drawImage(img, 512+x,y,w,h,512+dx,dy,w,h);
      return canvas.toDataURL('image/webp', 0.9).split(',')[1];
    }, { png: source.toString('base64'), rect });
    await writeFile(new URL(`./src/assets/orathia/characters/v2/atlases/${id}.webp`, import.meta.url), Buffer.from(output,'base64'));
  }
} finally {
  await browser.close();
}
