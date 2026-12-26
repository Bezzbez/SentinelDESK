// Takes the two pictures of the hall from the 3D scene itself, so that both always show the same.
// Run it after changing anything in apps/web/src/features/landing/scene, with the web app running:
//   node scripts/hall-picture.mjs http://localhost:3000
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const site = process.argv[2] ?? 'http://localhost:3000';
/**
 * Wide: as high as the window, and wider than most of them. Phone: the upper 62 % of the window,
 * see features/landing/sky.tsx.
 */
const pictures = [
  { name: 'crystal-hall', width: 1680, height: 840, share: 1, scale: 1.2 },
  { name: 'crystal-hall-phone', width: 750, height: 1000, share: 0.62, scale: 1.2 },
];
const browser = await chromium.launch({
  channel: process.platform === 'win32' ? 'msedge' : 'chrome',
});
for (const { name, width, height, share, scale } of pictures) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  // Time stands still, so this is the very first moment of the scene.
  await page.addInitScript(() => {
    performance.now = () => 1;
  });
  await page.goto(site);
  await page.locator('[data-scene=on] canvas').waitFor({ timeout: 60_000 });
  await page.evaluate(() => {
    const only = new CSSStyleSheet();
    only.replaceSync(
      'main *, nextjs-portal { visibility: hidden } [data-scene], [data-scene] canvas { visibility: visible } [data-scene] * { transition: none !important }',
    );
    document.adoptedStyleSheets = [only];
    // The color behind the glass belongs to the picture.
    document.querySelector('[data-scene] canvas').parentElement.parentElement.style.visibility =
      'visible';
  });
  await page.waitForTimeout(500);
  const chrome = await page.context().newCDPSession(page);
  const { data } = await chrome.send('Page.captureScreenshot', {
    format: 'webp',
    quality: 66,
    clip: { x: 0, y: 0, width, height: height * share, scale },
  });
  const file = new URL(`../apps/web/public/brand/${name}.webp`, import.meta.url);
  writeFileSync(file, Buffer.from(data, 'base64'));
  console.log(name, Math.round((data.length * 0.75) / 1024), 'KB');
}
await browser.close();
