import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, expect, test } from 'vitest';
import { useTabTitle } from './use-tab-title';

/** What Next does: a new element, and the old one goes. */
const nextWrites = (title: string) => {
  document.head.querySelector('title')?.remove();
  document.head.append(Object.assign(document.createElement('title'), { textContent: title }));
};
beforeEach(() => nextWrites('Task · SentinelDesk'));

const named = (name?: string) =>
  renderHook(({ name }) => useTabTitle(name), { initialProps: { name } });

test('the tab has the name, also when the general title comes later', async () => {
  const { unmount } = named('Write the notes');
  expect(document.title).toBe('Write the notes · SentinelDesk');
  nextWrites('Task · SentinelDesk');
  await waitFor(() => expect(document.title).toBe('Write the notes · SentinelDesk'));
  unmount();
  expect(document.title).toBe('Task · SentinelDesk');
});

test('the title of the next page wins, before or after this one leaves', async () => {
  const early = named('Write the notes');
  nextWrites('Projects · SentinelDesk');
  await waitFor(() => expect(document.title).toBe('Write the notes · SentinelDesk'));
  early.unmount();
  expect(document.title).toBe('Projects · SentinelDesk');

  const late = named('Write the notes');
  late.unmount();
  nextWrites('People · SentinelDesk');
  expect(document.title).toBe('People · SentinelDesk');
});

test('without any title yet, no second one is made', async () => {
  document.head.querySelector('title')!.remove();
  named('Write the notes');
  expect(document.querySelectorAll('title')).toHaveLength(0);
  nextWrites('Task · SentinelDesk');
  await waitFor(() => expect(document.title).toBe('Write the notes · SentinelDesk'));
  expect(document.querySelectorAll('title')).toHaveLength(1);
});
