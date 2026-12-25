import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { json, renderPage } from '@/test/render';
import { goTo, id, listedFinding, signedIn, unplanned, useAddress } from '@/test/work';
import { OrganizationGate } from '@/lib/organization';
import { mapOf } from './layout';
import { FindingMap } from './map';

vi.mock('next/navigation', () => ({
  useParams: () => ({ org: 'halden' }),
  useSearchParams: () => useAddress(),
}));
beforeEach(() => {
  goTo('/');
  // jsdom has no layout, so it cannot scroll.
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(cleanup);

const inTask = (n: number, name = 'Alpha') => ({
  task: {
    ...listedFinding(1).task!,
    id: id(200 + n),
    title: `Task ${n}`,
    project: { slug: name.toLowerCase(), name, status: 'active' as const },
  },
});
const on = (n: number) => ({
  system: { id: id(700 + n), name: `System ${n}`, kind: 'api' as const },
});

test('findings of one task and project are together, and shared boxes appear once', () => {
  const { nodes, lines, rows } = mapOf([
    listedFinding(1, { ...inTask(1), ...on(1) }),
    listedFinding(2, { ...unplanned, ...on(1) }),
    listedFinding(3, { ...inTask(2, 'Beta'), ...on(2) }),
    listedFinding(4, { ...inTask(1), ...on(2), daysShort: 3 }),
  ]);
  const column = (which: number) =>
    nodes.filter((node) => node.column === which).map(({ id: name, row }) => [name, row]);
  expect(rows).toBe(4);
  expect(column(0)).toEqual([
    ['project alpha', 0.5],
    ['project beta', 2],
  ]);
  expect(column(1)).toEqual([
    [`task ${id(201)}`, 0.5],
    [`task ${id(202)}`, 2],
    ['none 2', 3],
  ]);
  expect(column(2).map(([name]) => name)).toEqual([
    'finding 1',
    'finding 4',
    'finding 3',
    'finding 2',
  ]);
  expect(lines.filter(({ conflict }) => conflict).map(({ to }) => to.id)).toEqual(['finding 4']);
  // The unplanned one has no line to a project.
  expect(lines.filter(({ from }) => from.column === 0)).toHaveLength(2);
});

test('systems never overlap and never leave the map', () => {
  const many = Array.from({ length: 6 }, (_, n) => listedFinding(n + 1, on(n)));
  const shared = Array.from({ length: 6 }, (_, n) => listedFinding(n + 11, on(n)));
  const { nodes, rows } = mapOf([...many, ...shared]);
  const places = nodes
    .filter(({ column }) => column === 3)
    .map(({ row }) => row)
    .sort((a, b) => a - b);
  expect(places).toHaveLength(6);
  places.forEach((row, index) => {
    expect(row).toBeGreaterThanOrEqual(index ? places[index - 1]! + 1 : 0);
    expect(row).toBeLessThanOrEqual(rows - 1);
  });
});

const render = (findings: unknown[], next: string | null = null) =>
  renderPage(
    <OrganizationGate>
      <FindingMap />
    </OrganizationGate>,
    {
      ...signedIn('member'),
      'GET /orgs/halden/findings?open=true&limit=100': json({ findings, next }),
    },
  );

test('a link to one finding opens with it chosen, and a click chooses another box', async () => {
  goTo('/?finding=2');
  render([listedFinding(1), listedFinding(2, { ...unplanned, ...on(1) })]);
  const map = within(await screen.findByRole('group', { name: 'Map' }));
  const pressed = () => map.getAllByRole('button', { pressed: true }).map((button) => button.title);
  expect(pressed()).toEqual(['SD-2 Finding 2']);
  const chosen = () => within(screen.getByRole('region', { name: 'Chosen' }));
  chosen().getByRole('heading', { name: 'SD-2 Finding 2' });
  expect(chosen().getByRole('link', { name: 'Open' }).getAttribute('href')).toBe(
    '/o/halden/findings/2',
  );
  fireEvent.click(map.getByRole('button', { name: /^Project: ?Customer portal/ }));
  expect(pressed()).toEqual(['Customer portal']);
  chosen().getByText('1 open finding on this map');
});

test('a closed finding is not on the map, and that is said', async () => {
  goTo('/?finding=9');
  render([listedFinding(1)], 'more');
  await screen.findByText(/^SD-9 is not on the map\./);
  screen.getByText(/^These are the 100 most serious open findings\./);
});

test('the outline says everything the drawing does', async () => {
  render([
    listedFinding(1, { daysShort: 5 }),
    listedFinding(2, unplanned),
    listedFinding(3, { planned: true, task: null }),
  ]);
  const [outline] = await screen.findAllByRole('list');
  const text = outline!.textContent!;
  for (const words of [
    'Customer portal',
    'Task 1',
    'SD-1 Finding 1',
    'Fix 5 days too late',
    'Billing API',
    'No task yet',
    "In projects that you can't see",
  ])
    expect(text).toContain(words);
});
