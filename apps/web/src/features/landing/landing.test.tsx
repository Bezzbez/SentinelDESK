import { render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { beforeEach, expect, test, vi } from 'vitest';
import { Landing } from './landing';

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
});

test('the server sends the whole story, readable and without inline styles', () => {
  const html = renderToString(<Landing />);
  expect(html).toContain('Close it with proof');
  expect(html).toContain('Rewrite the audit trail');
  // The Content Security Policy would block them.
  expect(html).not.toMatch(/ style="/);
});

test('every example says that it is a sample, and signing in is never far', () => {
  render(<Landing />);
  expect(screen.getAllByText('Sample data')).toHaveLength(4);
  screen.getByText('All people, projects and findings on this page are samples.');
  for (const link of screen.getAllByRole('link', { name: 'Sign in' }))
    expect(link.getAttribute('href')).toBe('/sign-in');
});
