import type { Role, TaskDetails } from '@sentineldesk/contracts';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { li as MovingItem } from 'motion/react-m';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { Glide } from '@/components/glide';
import { failure, json, renderPage } from '@/test/render';
import { goTo, mara, project, signedIn, task, useAddress } from '@/test/work';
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
    if (this.querySelector(':scope > section')) return new DOMRect(0, 100, 1180, 600);
    if (!column) return new DOMRect();
    const left = [...column.parentElement!.children].indexOf(column) * 300;
    if (this === column) return new DOMRect(left, 100, 280, column.matches(':has(li)') ? 600 : 60);
    if (this.tagName !== 'LI') return new DOMRect();
    // A browser counts a card that is held by the mouse where it is drawn.
    const [x = 0, y = 0] = (this as HTMLElement).style.translate.split(' ').map(parseFloat);
    const row = [...this.parentElement!.children].indexOf(this);
    return new DOMRect(left + (x || 0), 150 + row * 100 + (y || 0), 280, 90);
  });
});
afterEach(() => {
  watcher.disconnect();
  cleanup();
});

/** Three cards. The first one is In progress and Jun's, and the API moves it to In review. */
async function openBoard({
  role = 'manager' as Role,
  first = {} as Partial<TaskDetails>,
  answer = null as (() => Response | Promise<Response>) | null,
} = {}) {
  let now = task(1, { status: 'in_progress', ...first });
  const listed = () =>
    [now, task(2, { status: 'in_progress' }), task(3, { status: 'todo' })].map(
      ({ description: _d, doneAt: _a, ...shown }) => shown,
    );
  const { requests } = renderPage(
    <OrganizationGate>
      <ProjectTasks project={project()} />
    </OrganizationGate>,
    {
      ...signedIn(role),
      'GET /orgs/halden/tasks?project=portal&limit=100': () =>
        json({ tasks: listed(), next: null })(),
      [`POST /orgs/halden/tasks/${now.id}/status`]: () => {
        if (answer) return answer();
        now = { ...now, status: 'in_review', version: 2 };
        return json(now)();
      },
    },
  );
  await screen.findByRole('link', { name: 'Task 1' });
  // The code that moves things arrives after the page.
  await import('@/components/glide-features');
  await new Promise((resolve) => setTimeout(resolve, 100));
  // Nothing moves when the board opens.
  expect(drawn).toEqual({});
  return {
    sent: () => requests.filter(({ route }) => route.startsWith('POST')).map(({ body }) => body),
  };
}

/** Moves the first card to In review with its menu. */
async function moveTaskOne() {
  await openBoard();
  const trigger = screen.getByRole('button', { name: 'Move Task 1' });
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

describe('dragging', () => {
  beforeEach(() => preferReduced(false));
  const link = () => screen.getByRole('link', { name: 'Task 1' });
  const card = () => link().closest('li')!;
  const column = (name: RegExp) => screen.getByRole('region', { name });
  /** The middle of a column, by its place from the left. Task 1 starts in the second one. */
  const at = (index: number, y = 300) => ({ clientX: index * 300 + 140, clientY: y });
  const mouse = { pointerId: 1, isPrimary: true, pointerType: 'mouse', button: 0, buttons: 1 };
  const finger = { ...mouse, pointerId: 2, pointerType: 'touch' };
  const press = (pointer = mouse, on: Element = link()) =>
    fireEvent.pointerDown(on, { ...pointer, ...at(1, 180) });
  const move = (index: number, y?: number, pointer = mouse) =>
    fireEvent.pointerMove(card(), { ...pointer, ...at(index, y) });
  const release = (index: number, pointer = mouse) =>
    fireEvent.pointerUp(card(), { ...pointer, buttons: 0, ...at(index) });
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  /** Whether a click on the link reaches the page, where Next would follow it. */
  const opens = () => {
    let reached = false;
    const listen = (event: Event) => {
      reached = true;
      event.preventDefault();
    };
    link().addEventListener('click', listen, { once: true });
    fireEvent.click(link());
    link().removeEventListener('click', listen);
    return reached;
  };
  const isBack = () => expect(card().style.translate).toBe('');

  test('shows where a card may go, and moves it there', async () => {
    const { sent } = await openBoard();
    link().focus();
    press();
    move(1, 200);
    expect(column(/To do/)).toHaveProperty('className', expect.stringContaining('border-dashed'));
    expect(column(/In review/).className).toContain('border-dashed');
    expect(column(/Done/).className).toContain('opacity-50');
    expect(column(/Done/).querySelector('h3 svg')!.classList).toContain('lucide-ban');
    move(2);
    expect(card().style.translate).toBe('300px 120px');
    expect(column(/In review/).className).toContain('outline-blue');
    release(2);
    expect(opens()).toBe(false);
    // It waits where it was dropped until the API has answered, and glides on from there.
    expect(card().style.translate).toBe('300px 120px');
    await screen.findByText('Moved to In review: Task 1');
    expect(sent()).toEqual([{ status: 'in_review', version: 1 }]);
    expect(column(/In review/).contains(card())).toBe(true);
    expect(column(/In review/).className).not.toContain('blue');
    isBack();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Move Task 1' }));
    await waitFor(() => expect(card().style.transform).toMatch(/^(none)?$/));
    await wait(60);
    expect(opens()).toBe(true);
  });

  test('counts the room below a short column as that column', async () => {
    const { sent } = await openBoard();
    press();
    move(2, 600);
    fireEvent.pointerUp(card(), { ...mouse, ...at(2, 600) });
    await screen.findByText('Moved to In review: Task 1');
    expect(sent()).toHaveLength(1);
  });

  test.each([
    ['a column that skips a step', 3],
    ['its own column', 1],
    ['nowhere', 9],
  ])('dropping on %s changes nothing', async (_name, index) => {
    const { sent } = await openBoard();
    press();
    move(index);
    if (index === 3) expect(card().className).toContain('cursor-no-drop');
    release(index);
    await waitFor(isBack);
    expect(column(/In progress/).contains(card())).toBe(true);
    expect(column(/Done/).className).not.toContain('opacity-50');
    expect(sent()).toEqual([]);
  });

  test('a task with open findings cannot be dropped on Done', async () => {
    const { sent } = await openBoard({
      first: { status: 'in_review', findings: { open: 1, worst: 'high', conflictOn: null } },
    });
    fireEvent.pointerDown(link(), { ...mouse, ...at(2, 180) });
    move(3);
    expect(column(/Done/).className).toContain('opacity-50');
    release(3);
    await waitFor(isBack);
    expect(sent()).toEqual([]);
  });

  test('Escape cancels, and letting go afterwards does not open the task', async () => {
    const { sent } = await openBoard();
    press();
    move(2);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(column(/In review/).className).not.toContain('blue');
    move(2);
    release(2);
    expect(opens()).toBe(false);
    await waitFor(isBack);
    expect(sent()).toEqual([]);
  });

  test('a click with an unsteady hand still opens the task', async () => {
    await openBoard();
    press();
    fireEvent.pointerMove(card(), { ...mouse, clientX: 443, clientY: 182 });
    release(1);
    expect(card().style.translate).toBe('');
    expect(opens()).toBe(true);
  });

  test('a refused move takes the card back and says why', async () => {
    const message = 'This task is waiting for something.';
    await openBoard({ answer: failure(409, 'WRONG_STATUS_STEP', message) });
    press();
    move(2);
    release(2);
    expect(card().style.translate).toBe('300px 120px');
    await screen.findByText(message);
    await waitFor(isBack);
    expect(column(/In progress/).contains(card())).toBe(true);
  });

  test('only people who may move a card can drag it, and not by its menu button', async () => {
    await openBoard({ role: 'member', first: { owner: mara } });
    press();
    move(2);
    expect(card().style.translate).toBe('');
    cleanup();
    await openBoard({ role: 'member' });
    press(mouse, screen.getByRole('button', { name: 'Move Task 1' }));
    move(2);
    expect(card().style.translate).toBe('');
  });

  test('a finger lifts the card by resting on it, and scrolls the page otherwise', async () => {
    const { sent } = await openBoard();
    const scrolls = () => fireEvent.touchMove(link(), { cancelable: true });
    press(finger);
    move(1, 220, finger);
    await wait(400);
    move(2, 300, finger);
    expect(card().style.translate).toBe('');
    expect(scrolls()).toBe(true);
    release(2, finger);

    press(finger);
    await waitFor(() => expect(card().className).toContain('shadow-xl'));
    expect(scrolls()).toBe(false);
    expect(fireEvent.contextMenu(link())).toBe(false);
    move(2, 300, finger);
    release(2, finger);
    await screen.findByText('Moved to In review: Task 1');
    expect(sent()).toHaveLength(1);
    expect(scrolls()).toBe(true);
  });

  test('the browser taking over the finger cancels', async () => {
    const { sent } = await openBoard();
    press(finger);
    await waitFor(() => expect(card().className).toContain('shadow-xl'));
    move(2, 300, finger);
    fireEvent.pointerCancel(card(), finger);
    await waitFor(isBack);
    expect(sent()).toEqual([]);
  });
});
