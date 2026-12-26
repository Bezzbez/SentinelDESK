import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { duration, ease, inCss } from './motion';

it('moves in code as in the styles', () => {
  const css = readFileSync('src/app/globals.css', 'utf8');
  for (const [name, time] of Object.entries(duration))
    expect(css).toContain(`--transition-duration-${name}: ${time}ms;`);
  for (const [name, curve] of Object.entries(ease))
    expect(css).toContain(`--ease-${name}: ${inCss(curve)};`);
});
