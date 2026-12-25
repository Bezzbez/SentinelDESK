import { expect, test } from 'vitest';
import { pointOn, wayOf } from './light';

test('a light starts and ends on its line, before the arrow, and turns with it', () => {
  const way = wayOf(100, 40, 308, 240);
  expect(pointOn(way, 0)).toEqual({ x: 100, y: 40, angle: 0 });
  expect(pointOn(way, 1)).toEqual({ x: 300, y: 240, angle: 0 });
  const middle = pointOn(way, 0.5);
  expect([middle.x, middle.y]).toEqual([200, 140]);
  // Downwards, and steeper than the straight way there.
  expect(middle.angle).toBeGreaterThan(Math.atan2(200, 200));
  expect(pointOn(wayOf(100, 240, 308, 40), 0.5).angle).toBeCloseTo(-middle.angle);
});

test('a level line stays level', () => {
  for (const part of [0, 0.3, 0.8]) expect(pointOn(wayOf(0, 50, 208, 50), part).y).toBeCloseTo(50);
});
