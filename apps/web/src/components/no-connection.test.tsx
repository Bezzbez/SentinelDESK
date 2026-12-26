import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { NoConnection } from './no-connection';

const { useOffline } = vi.hoisted(() => ({ useOffline: vi.fn(() => false) }));
vi.mock('next/offline', () => ({ useOffline }));

/** Always there, so that screen readers notice when the message appears. */
const region = () => document.querySelector('[aria-live="assertive"]')!;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

test('says nothing while there is a connection', () => {
  useOffline.mockReturnValue(false);
  render(<NoConnection />);
  expect(region().textContent).toBe('');
});

test('tells a lost connection from a server that is out of reach', () => {
  useOffline.mockReturnValue(true);
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  const { rerender } = render(<NoConnection />);
  expect(region().textContent).toMatch(/^You are offline\. Pages open again/);
  online.mockReturnValue(true);
  rerender(<NoConnection />);
  expect(region().textContent).toMatch(/^We can't reach SentinelDesk\. Pages open again/);
});
