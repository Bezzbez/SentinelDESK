import { expect, test, type Page } from '@playwright/test';
import { cutTextOf } from './helpers';

/** How much the crystal above the title changes within three seconds: the mean per color, of 255. */
async function changeOnPhone(page: Page) {
  const clip = { x: 40, y: 80, width: 310, height: 140 };
  const shot = async () => (await page.screenshot({ clip })).toString('base64');
  // Three moments, because it may be on its way back to where it was.
  const shots = [await shot()];
  for (let i = 0; i < 2; i++) {
    await page.waitForTimeout(1500);
    shots.push(await shot());
  }
  // On an empty page, because the policy of the app does not let it read them.
  const other = await page.context().newPage();
  const change = await other.evaluate(async (pictures) => {
    const [a, b, c] = await Promise.all(
      pictures.map(async (picture) => {
        const image = new Image();
        image.src = `data:image/png;base64,${picture}`;
        await image.decode();
        const canvas = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
        canvas.drawImage(image, 0, 0);
        return canvas.getImageData(0, 0, image.width, image.height).data;
      }),
    );
    const between = (one: Uint8ClampedArray, two: Uint8ClampedArray) =>
      one.reduce((sum, value, at) => sum + Math.abs(value - two[at]!), 0) / (one.length * 0.75);
    return Math.max(between(a!, b!), between(b!, c!), between(a!, c!));
  }, shots);
  await other.close();
  return change;
}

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
  // Anything else, and any SVG element, would be drawn by the processor 60 to 144 times a second.
  const costly = await page.evaluate(() =>
    document.getAnimations().flatMap((animation) => {
      const effect = animation.effect as KeyframeEffect;
      const { target } = effect;
      const others = effect
        .getKeyframes()
        .flatMap(Object.keys)
        .filter(
          (name) =>
            !/^(transform|translate|rotate|scale|opacity|offset|computedOffset|easing|composite)$/.test(
              name,
            ),
        );
      return target instanceof SVGElement || others.length ? [`${target?.tagName} ${others}`] : [];
    }),
  );
  expect(costly).toEqual([]);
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
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await expect.poll(moving).toBeGreaterThan(10);
    await page.getByRole('button', { name: 'Pause the animation' }).click();
    await expect.poll(moving).toBe(0);
    if (width === 390) expect(await changeOnPhone(page)).toBeLessThan(0.1);
    await page.getByRole('button', { name: 'Play the animation' }).click();
    await expect.poll(moving).toBeGreaterThan(10);
    // Something that runs is not enough. It was 4 at most when nobody could see it on a real phone.
    if (width === 390) expect(await changeOnPhone(page)).toBeGreaterThan(6);
  }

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
