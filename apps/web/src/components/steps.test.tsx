import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { Steps } from './steps';

afterEach(cleanup);

test('a step that is reached keeps its element, so that its bar can fill', () => {
  const steps = ['one', 'two', 'three'] as const;
  const names = { one: 'One', two: 'Two', three: 'Three' };
  const shown = () => screen.getAllByRole('listitem');
  const reached = () => shown().filter((step) => step.hasAttribute('data-reached')).length;

  const { rerender } = render(<Steps steps={steps} names={names} current="one" />);
  const before = shown();
  expect(reached()).toBe(1);

  rerender(<Steps steps={steps} names={names} current="two" />);
  expect(shown()).toEqual(before);
  expect(reached()).toBe(2);
  expect(shown().map((step) => step.getAttribute('aria-current'))).toEqual([null, 'step', null]);
});
