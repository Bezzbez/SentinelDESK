// @vitest-environment node
import { NextRequest } from 'next/server';
import { expect, test } from 'vitest';
import { proxy } from './proxy';

const passedOn = (path: string, headers: Record<string, string> = {}) => {
  const answer = proxy(new NextRequest(`http://localhost:3000${path}`, { headers }));
  return (name: string) => answer.headers.get(`x-middleware-request-${name}`);
};

test('the page learns its own address, and never from the visitor', () => {
  const header = passedOn('/o/halden/tasks?owner=me', { 'x-page-address': '/o/other' });
  expect(header('x-page-address')).toBe('/o/halden/tasks?owner=me');
});

test('every page has a nonce of its own', () => {
  const nonces = ['/', '/'].map((path) => passedOn(path, { 'x-nonce': 'mine' })('x-nonce'));
  expect(nonces[0]).toMatch(/^[\w+/]{22}==$/);
  expect(nonces[0]).not.toBe(nonces[1]);
});
