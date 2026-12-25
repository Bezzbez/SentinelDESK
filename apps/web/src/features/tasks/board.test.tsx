import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { li as MovingItem } from 'motion/react-m';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Glide } from '@/components/glide';
import { json, renderPage } from '@/test/render';
import { goTo, project, signedIn, task, useAddress } from '@/test/work';
import { ProjectTasks } from '../projects/project-tasks';
import { OrganizationGate } from '../shell/organization';
// The page fetches the board only when it is shown. Here it is ready from the start.
import './board';

vi.mock('next/navigation', () => ({
  useParams: () => ({ org: 'halden' }),
  useSearchParams: () => useAddress(),
}));

/** The setting of the device. Motion reads it once and then listens for changes. */
let reduced = false;
const listeners = new Set<() => void>();
const preferReduced = (value: boolean) => {
  reduced = value;
  listeners.forEach((listener) => listener());
};
vi.stubGlobal('matchMedia', (query: string) => ({
  get matches() {
    return query.includes('reduced-motion') && reduced;
  },
  addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
}));

/** The places where each card was drawn on its way, by its title. */
let drawn: Record<string, Set<string>> = {};
const watcher = new MutationObserver((changes) => {
  for (const { target } of changes) {
    const { tagName, style, textContent } = target as HTMLElement;
    if (tagName === 'LI' && style.transform.includes('translate'))
      (drawn[textContent!.slice(0, 6)] ??= new Set()).add(style.transform);
  }
});

beforeEach(() => {
  goTo('/?view=board');
  drawn = {};
  watcher.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['style'] });
  // jsdom has no layout, so cards get a place from their column and their row.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const column = this.closest('section section');
    if (this.tagName !== 'LI' || !column) return new DOMRect();
    const left = [...column.parentElement!.children].indexOf(column) * 300;
    return new DOMRect(left, [...this.parentElement!.children].indexOf(this) * 100, 280, 90);
  });
});
afterEach(() => {
  watcher.disconnect();
  cleanup();
});

/** Moves the first of three cards from In progress to In review. */
async function moveTaskOne() {
  let now = task(1, { status: 'in_progress' });
  const listed = () =>
    [now, task(2, { status: 'in_progress' }), task(3, { status: 'todo' })].map(
      ({ description: _d, doneAt: _a, ...shown }) => shown,
    );
  renderPage(
    <OrganizationGate>
      <ProjectTasks project={project()} />
    </OrganizationGate>,
    {
      ...signedIn('manager'),
      'GET /orgs/halden/tasks?project=portal&limit=100': () =>
        json({ tasks: listed(), next: null })(),
      [`POST /orgs/halden/tasks/${now.id}/status`]: () => {
        now = { ...now, status: 'in_review', version: 2 };
        return json(now)();
      },
    },
  );
  const trigger = await screen.findByRole('button', { name: 'Move Task 1' });
  // The code that moves things arrives after the page.
  await import('@/components/glide-features');
  await new Promise((resolve) => setTimeout(resolve, 100));
  // Nothing moves when the board opens.
  expect(drawn).toEqual({});

  fireEvent.keyDown(trigger, { key: 'Enter' });
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Send to review' }));
  await screen.findByText('Moved to In review: Task 1');
  const column = screen.getByRole('region', { name: /In review/ });
  return within(column).getByRole('button', { name: 'Move Task 1' });
}

test('a moved card glides, the next one closes the gap, and the others stay where they are', async () => {
  preferReduced(false);
  const card = await moveTaskOne();
  await waitFor(() => expect(drawn['Task 1']!.size).toBeGreaterThan(2));
  expect(Object.keys(drawn).toSorted()).toEqual(['Task 1', 'Task 2']);
  // It can be used while it glides, and ends without anything left on it.
  expect(document.activeElement).toBe(card);
  await waitFor(() => expect(card.closest('li')!.style.transform).toMatch(/^(none)?$/));
});

test('nothing moves for people who prefer reduced motion', async () => {
  preferReduced(true);
  const card = await moveTaskOne();
  await new Promise((resolve) => setTimeout(resolve, 300));
  expect(document.activeElement).toBe(card);
  // Motion may draw the old place once more, but no place on the way to the new one.
  for (const places of Object.values(drawn)) expect(places.size).toBe(1);
  expect(card.closest('li')!.style.transform).toMatch(/^(none)?$/);
});

test('the server sends no inline styles, which the Content Security Policy would refuse', () => {
  expect(
    renderToString(
      <Glide>
        <MovingItem layout="position" layoutId="a">
          Task 1
        </MovingItem>
      </Glide>,
    ),
  ).toBe('<li>Task 1</li>');
});
