import { afterEach, expect, test, vi } from 'vitest';
import { canShowScene } from './capable';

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
  ['data is being saved', { connection: { saveData: true } }],
  ['the network is slow', { connection: { effectiveType: '3g' } }],
  ['memory is small', { deviceMemory: 2 }],
  ['the processor is small', { hardwareConcurrency: 2 }],
])('the picture stays when %s', (_, about) => {
  device(about);
  expect(canShowScene()).toBe(false);
});
