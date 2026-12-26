import { afterEach, expect, test, vi } from 'vitest';
import { canShowScene, goodNetwork } from './capable';

const device = ({ calm = false, webgl = true, ...about }: Record<string, unknown> = {}) => {
  vi.stubGlobal('matchMedia', () => ({ matches: calm }));
  vi.stubGlobal('navigator', { hardwareConcurrency: 8, ...about });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    (webgl ? { getExtension: () => null } : null) as never,
  );
};
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test('the 3D scene is shown where it can be drawn, also when the browser tells little', () => {
  device();
  expect(canShowScene()).toBe(true);
});

test.each([
  ['motion is turned off', { calm: true }],
  ['there is no graphics card', { webgl: false }],
  ['memory is small', { deviceMemory: 2 }],
  ['the processor is small', { hardwareConcurrency: 2 }],
])('the picture stays when %s', (_, about) => {
  device(about);
  expect(canShowScene()).toBe(false);
});

const network = (about: object) => Object.assign(new EventTarget(), about);
const answer = async (signal = new AbortController().signal) => {
  let good = false;
  void goodNetwork(signal).then(() => (good = true));
  await Promise.resolve();
  return () => Promise.resolve().then(() => good);
};

test('a network that is good enough, or that the browser says nothing about, is not waited for', async () => {
  device();
  expect(await (await answer())()).toBe(true);
  for (const effectiveType of ['4g', '3g']) {
    device({ connection: network({ effectiveType }) });
    expect(await (await answer())()).toBe(true);
  }
});

test.each(['2g', 'slow-2g'])('a network of "%s" only delays the scene', async (effectiveType) => {
  const connection = network({ effectiveType });
  device({ connection });
  const good = await answer();
  connection.dispatchEvent(new Event('change'));
  expect(await good()).toBe(false);
  Object.assign(connection, { effectiveType: '3g' }).dispatchEvent(new Event('change'));
  expect(await good()).toBe(true);
});

test('nothing is loaded while data is being saved, or for someone who has left', async () => {
  const connection = network({ effectiveType: '4g', saveData: true });
  device({ connection });
  const leaving = new AbortController();
  const good = await answer(leaving.signal);
  connection.dispatchEvent(new Event('change'));
  expect(await good()).toBe(false);
  leaving.abort();
  Object.assign(connection, { saveData: false }).dispatchEvent(new Event('change'));
  expect(await good()).toBe(false);
});
