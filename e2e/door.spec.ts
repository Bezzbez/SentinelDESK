import { expect, test } from '@playwright/test';
import { cutTextOf } from './helpers';

test('the sign-in page moves, can be paused, and is still for people who want that', async ({
  page,
}, info) => {
  const problems: string[] = [];
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  const moving = () =>
    page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length);

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/sign-in');
  // The form does not wait for any of it.
  await page.getByLabel('Email').fill('mara@halden.example');
  await expect.poll(moving).toBeGreaterThan(10);
  for (const [width, height] of [
    [1440, 900],
    [1366, 768],
    [860, 1100],
    [390, 844],
    [320, 640],
  ] as const) {
    await page.setViewportSize({ width, height });
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(extra, `scrolls sideways at ${width} px`).toBeLessThanOrEqual(0);
    await page.screenshot({ path: info.outputPath(`sign-in-${width}.png`) });
  }
  await page.getByRole('button', { name: 'Pause the animation' }).click();
  await expect.poll(moving).toBe(0);
  await page.getByRole('button', { name: 'Play the animation' }).click();
  await expect.poll(moving).toBeGreaterThan(10);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(moving).toBe(0);
  await expect(page.getByRole('button', { name: /animation/ })).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('sign-in-still.png') });
  expect(problems).toEqual([]);
});

test('very large text fits on the smallest phone before signing in', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const path of ['/', '/sign-in', '/forgot-password']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    for (const width of [320, 390])
      expect(await cutTextOf(page, width), `${path} at ${width} px`).toEqual([]);
  }
});
