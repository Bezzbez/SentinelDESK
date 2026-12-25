import { act, cleanup, renderHook } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import {
  forgetInvitation,
  inCookie,
  notedInvitation,
  noteInvitation,
  takeNote,
} from './kept-invitation';
import { takeTokenFromAddress, useLinkToken } from './link-token';

const token = 'a'.repeat(43);
const other = 'b'.repeat(43);
beforeEach(() => window.history.replaceState(null, '', '/reset'));
afterEach(() => {
  cleanup();
  forgetInvitation();
  vi.useRealTimers();
});

test('the token is read once and leaves the address bar', () => {
  window.history.replaceState(null, '', `/reset#${token}`);
  const steps = window.history.length;
  expect(takeTokenFromAddress()).toBe(token);
  expect(window.location.href).toBe('http://localhost:3000/reset');
  expect(window.history.length).toBe(steps);
  expect(takeTokenFromAddress()).toBeNull();
});

test('something that is not a token is removed too, and not used', () => {
  window.history.replaceState(null, '', '/reset#<script>');
  expect(takeTokenFromAddress()).toBeNull();
  expect(window.location.hash).toBe('');
});

test("React's double effects in development do not lose the token", () => {
  window.history.replaceState(null, '', `/reset#${token}`);
  const { result } = renderHook(() => useLinkToken(), { wrapper: StrictMode });
  expect(result.current).toBe(token);
});

test('a second link opened in the same tab replaces the first', () => {
  window.history.replaceState(null, '', `/reset#${token}`);
  const { result } = renderHook(() => useLinkToken());
  window.history.replaceState(null, '', `/reset#${other}`);
  act(() => void window.dispatchEvent(new HashChangeEvent('hashchange')));
  expect(result.current).toBe(other);
});

test('no token gives null', () => {
  expect(renderHook(() => useLinkToken()).result.current).toBeNull();
});

test('a noted invitation is given back once and then gone', () => {
  noteInvitation('leo@halden.example');
  expect(notedInvitation()).toMatchObject({ email: 'leo@halden.example' });
  expect(takeNote()).toBe(inCookie);
  expect(takeNote()).toBeNull();
  expect(window.sessionStorage.length).toBe(0);
});

test('a noted invitation is forgotten after 15 minutes', () => {
  vi.useFakeTimers();
  noteInvitation('leo@halden.example');
  vi.advanceTimersByTime(15 * 60_000 + 1);
  expect(notedInvitation()).toBeNull();
  expect(window.sessionStorage.length).toBe(0);
});

test('a note from an older version, with a token in it, is removed', () => {
  const old = { token, email: 'leo@halden.example', until: Date.now() + 60_000 };
  window.sessionStorage.setItem('sentineldesk.invitation', JSON.stringify(old));
  expect(notedInvitation()).toBeNull();
  expect(window.sessionStorage.length).toBe(0);
});
