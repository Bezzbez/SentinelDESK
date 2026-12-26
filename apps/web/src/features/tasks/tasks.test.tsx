import type { Comment, HistoryEvent, Me, Person, TaskDetails } from '@sentineldesk/contracts';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { catchDownloads, file } from '@/test/file';
import { empty, failure, json, renderPage } from '@/test/render';
import {
  goTo,
  id,
  jun,
  listedFinding,
  mara,
  priya,
  project,
  signedIn,
  task,
  useAddress,
} from '@/test/work';
import { ProjectTasks } from '../projects/project-tasks';
import { forgetDrafts, hasDrafts } from '@/lib/drafts';
import { OrganizationGate } from '@/lib/organization';
// The page fetches the board only when it is shown. Here it is ready from the start.
import './board';
import { readFilters, startFilters, toAddress, toQuery } from './filters';
import { historyWords } from '@/components/history/history-words';
import { scaleFor } from './scale';
import { TaskPage } from './task-page';
import { Tasks } from './tasks';

vi.mock('next/navigation', () => ({
  useParams: () => ({ org: 'halden', id: task(1).id }),
  useSearchParams: () => useAddress(),
}));
beforeEach(() => {
  goTo('/');
  vi.spyOn(window.history, 'replaceState').mockImplementation((_state, _title, url) =>
    goTo(String(url)),
  );
});
afterEach(() => {
  cleanup();
  forgetDrafts();
});

const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
/** Lists leave out what only the task's own page shows. */
const pages = (tasks: TaskDetails[], next: string | null = null) =>
  json({ tasks: tasks.map(({ description: _d, doneAt: _a, ...listed }) => listed), next });
const clashed = failure(409, 'CHANGED_MEANWHILE', 'Someone changed this meanwhile.');

test('filters go to the address and back, and nonsense in it is ignored', () => {
  expect(toAddress(startFilters)).toBe('');
  const filters = { ...startFilters, owner: 'everyone' as const, late: 'true' as const };
  expect(toAddress(filters)).toBe('?owner=everyone&late=true');
  expect(readFilters(new URLSearchParams('owner=everyone&late=true'))).toEqual(filters);
  expect(readFilters(new URLSearchParams('owner=x&status=x&late=x&project=../a'))).toEqual(
    startFilters,
  );
  // No task is both, so the address cannot ask for both.
  expect(readFilters(new URLSearchParams('late=true&dueSoon=true'))).toEqual({
    ...startFilters,
    late: 'true',
  });
  expect(toQuery({ ...startFilters, dueSoon: 'true' })).toMatchObject({ dueSoon: 'true' });
  expect(toQuery(startFilters)).toMatchObject({ owner: 'me', unfinished: 'true' });
  expect(toQuery({ ...startFilters, status: 'done' })).toMatchObject({
    status: 'done',
    unfinished: undefined,
  });
});

test('the history reads as sentences', () => {
  const words = (action: string, changes: HistoryEvent['changes'] = {}) =>
    historyWords({ action, changes });
  expect(words('task.created', { title: { from: null, to: 'A' } })).toBe('created the task');
  expect(words('task.status_changed', { status: { from: 'todo', to: 'in_progress' } })).toBe(
    'changed the status from To do to In progress',
  );
  expect(
    words('task.updated', {
      owner: { from: 'Jun', to: 'Priya' },
      endsOn: { from: '2020-01-02', to: '2020-02-03' },
      description: { from: null, to: null },
    }),
  ).toBe(
    'changed the owner from Jun to Priya, the end date from 2 Jan 2020 to 3 Feb 2020 and the description',
  );
  // Without values, because the reader cannot open the record any more.
  expect(words('task.updated')).toBe('changed the task');
});

const both = (from: string | null, to: string | null) => ({ from, to });
test.each<[action: string, changes: HistoryEvent['changes'], words: string, hidden: string]>([
  ['organization.created', { name: both(null, 'A') }, 'created the organization', ''],
  [
    'organization.updated',
    { name: both('A', 'B'), timeZone: both('UTC', 'Europe/Stockholm') },
    'changed the name from “A” to “B” and the time zone from UTC to Europe, Stockholm',
    'changed the settings',
  ],
  ['organization.suspended', {}, 'suspended the organization', ''],
  ['organization.restored', {}, 'restored the organization', ''],
  [
    'organization.audit_exported',
    { rows: both(null, '10000') },
    'downloaded the audit trail (10,000 changes)',
    'downloaded the audit trail',
  ],
  [
    'organization.findings_exported',
    { rows: both(null, '1') },
    'downloaded 1 finding',
    'downloaded findings',
  ],
  [
    'organization.tasks_exported',
    { rows: both(null, '12'), filters: both(null, 'priority high, late') },
    'downloaded 12 tasks, filtered by: priority high, late',
    'downloaded tasks',
  ],
  [
    'member.role_changed',
    { role: both('member', 'manager') },
    'changed the role from Member to Manager',
    'changed the role',
  ],
  ['member.suspended', { status: both('active', 'suspended') }, 'suspended the member', ''],
  ['member.restored', { status: both('suspended', 'active') }, 'restored the member', ''],
  ['member.sessions_ended', {}, 'signed the member out everywhere', ''],
  [
    'invitation.sent',
    { email: both(null, 'a@b.example'), role: both(null, 'admin') },
    'invited a@b.example as an admin',
    'sent an invitation',
  ],
  [
    'invitation.accepted',
    { status: both('open', 'accepted'), role: both(null, 'member') },
    'accepted the invitation and joined as a member',
    'accepted the invitation',
  ],
  ['invitation.revoked', { status: both('open', 'revoked') }, 'revoked the invitation', ''],
  ['team.created', { name: both(null, 'A'), members: both(null, 'Jun') }, 'created the team', ''],
  [
    'team.renamed',
    { name: both('A', 'B') },
    'changed the name from “A” to “B”',
    'changed the name',
  ],
  [
    'team.members_changed',
    { members: both('Jun, Mara', 'Priya') },
    'added Priya and removed Jun, Mara',
    'changed who is in the team',
  ],
  [
    'team.deleted',
    { name: both('A', null), members: both('Jun', null), projects: both('Portal', null) },
    'deleted the team “A”',
    'deleted the team',
  ],
  ['project.created', { name: both(null, 'A') }, 'created the project', ''],
  [
    'project.updated',
    { endsOn: both(null, '2020-02-03'), summary: both('A', ''), members: both(null, 'Priya') },
    'changed the end date from nothing to 3 Feb 2020 and the summary from “A” to nothing and added Priya',
    'changed the project',
  ],
  [
    'project.access_changed',
    { members: both(null, 'Priya'), teams: both('Design', null) },
    'added Priya and removed team access for Design',
    'changed who has access',
  ],
  [
    'project.status_changed',
    { status: both('active', 'completed') },
    'changed the status from Active to Completed',
    'changed the status',
  ],
  [
    'task.status_changed',
    { status: both('in_review', 'done') },
    'changed the status from In review to Done',
    'changed the status',
  ],
  ['comment.added', {}, 'added a comment', ''],
  ['comment.edited', {}, 'edited a comment', ''],
  ['comment.deleted', {}, 'deleted a comment', ''],
  ['system.created', { name: both(null, 'A') }, 'added the system', ''],
  [
    'system.updated',
    { kind: both('web', 'api'), environment: both('test', 'production') },
    'changed the kind from Web app to API and the environment from Test to Production',
    'changed the system',
  ],
  ['assessment.created', { name: both(null, 'A') }, 'created the assessment', ''],
  [
    'assessment.updated',
    { systems: both('Old API', 'Billing API'), authorizedBy: both(null, 'Dana') },
    'changed who authorized it from nothing to Dana, added the system Billing API and removed the system Old API',
    'changed the assessment',
  ],
  [
    'assessment.participants_changed',
    { participants: both('Jun', 'Priya') },
    'added Priya and removed Jun',
    'changed who takes part',
  ],
  [
    'assessment.status_changed',
    { status: both('draft', 'active') },
    'changed the status from Draft to Active',
    'changed the status',
  ],
  ['finding.created', { title: both(null, 'A') }, 'recorded the finding', ''],
  [
    'finding.updated',
    { severity: both('high', 'low'), dueOn: both('2020-01-02', '2020-02-03') },
    'changed the severity from High to Low and the due date from 2 Jan 2020 to 3 Feb 2020',
    'changed the finding',
  ],
  [
    'finding.planned',
    { task: both(null, 'Fix it') },
    'planned the fix in the task “Fix it”',
    'planned the fix',
  ],
  [
    'finding.moved',
    { task: both('A', 'B') },
    'moved the fix from “A” to “B”',
    'moved the fix to another task',
  ],
  [
    'finding.unplanned',
    { task: both('A', null) },
    'took the fix out of the task “A”',
    'took the fix out of its task',
  ],
  ['finding.status_changed', { status: both('open', 'in_progress') }, 'started the fix', ''],
  [
    'finding.retest_passed',
    { status: both('retest', 'closed') },
    'retested the fix: it passed, and the finding is closed',
    '',
  ],
  [
    'finding.retest_failed',
    { status: both('retest', 'in_progress') },
    'retested the fix: it failed',
    '',
  ],
  [
    'finding.closed_without_fix',
    { closure: both(null, 'accepted_risk'), reviewOn: both(null, '2020-02-03') },
    'closed it without a fix as an accepted risk, to be reviewed on 3 Feb 2020',
    'closed it without a fix',
  ],
  ['finding.retest_to_confirm', {}, 'retested the fix: it passed, and waits to be confirmed', ''],
  [
    'finding.fix_confirmed',
    { status: both('retest', 'closed') },
    'confirmed the fix, and the finding is closed',
    '',
  ],
  [
    'finding.fix_sent_back',
    { status: both('retest', 'in_progress') },
    'did not confirm the fix and sent it back',
    '',
  ],
  ['finding.reopened', { status: both('closed', 'open') }, 'reopened the finding', ''],
  ['finding.evidence_added', {}, 'added evidence', ''],
  ['finding.evidence_removed', {}, 'removed evidence', ''],
  [
    'task.something_new',
    { priority: both('low', 'constructor') },
    'changed the priority from Low to constructor (task.something_new)',
    "did something that this page can't describe (task.something_new)",
  ],
])('%s reads as a sentence, also when its values are hidden', (action, changes, words, hidden) => {
  expect(historyWords({ action, changes })).toBe(words);
  expect(historyWords({ action, changes: {} })).toBe(hidden || words);
});

test('history: names that every object has are read as plain text', () => {
  const both = { from: 'a', to: 'b' };
  for (const name of ['constructor', '__proto__', 'toString', 'valueOf']) {
    // Not as a literal, where __proto__ means something else.
    const changes = Object.fromEntries([[name, both]]);
    expect(historyWords({ action: name, changes })).toBe(
      `changed the ${name} from a to b (${name})`,
    );
  }
  const changes = { status: { from: 'constructor', to: 'todo' } };
  expect(historyWords({ action: 'task.updated', changes })).toBe(
    'changed the status from constructor to To do',
  );
});

test('the timeline covers whole months, always with today, and never too many labels', () => {
  const scale = scaleFor([{ startsOn: '2026-12-01', endsOn: '2027-01-31' }], '2026-12-24');
  expect(scale.labels.map(({ name }) => name)).toEqual(['Dec 2026', 'Jan 2027']);
  expect(scale.at('2026-12-01')).toBe(0);
  expect(scale.at('2027-01-31', 1)).toBe(100);
  expect(scale.at('2027-01-01')).toBe(50);
  expect(scaleFor([], '2026-12-24').labels).toHaveLength(1);
  const ages = scaleFor([{ startsOn: '0001-01-01', endsOn: '9999-12-31' }], '2026-12-24');
  expect(ages.labels.length).toBeLessThanOrEqual(18);
});

test('tasks start with my unfinished ones, and a filter changes the address and the question', async () => {
  const everyones = '?owner=me&priority=high&unfinished=true';
  const { requests } = renderPage(
    <OrganizationGate>
      <Tasks />
    </OrganizationGate>,
    {
      ...signedIn('member'),
      ...Object.fromEntries(
        ['active', 'completed', 'archived'].map((status) => [
          `GET /orgs/halden/projects?status=${status}`,
          json({ projects: [], next: null }),
        ]),
      ),
      'GET /orgs/halden/tasks?owner=me&unfinished=true': pages([task(1)], 'two'),
      'GET /orgs/halden/tasks?owner=me&unfinished=true&cursor=two': pages([task(2)]),
      'GET /orgs/halden/tasks?owner=me&unfinished=true&priority=high': pages([]),
      'GET /orgs/halden/tasks?owner=me&unfinished=true&dueSoon=true': pages([task(3)]),
    },
  );
  await screen.findByRole('link', { name: 'Task 1' });
  screen.getByText('First 1 task');
  press('Show more tasks');
  await screen.findByRole('link', { name: 'Task 2' });
  // The button is gone, so the focus is on the words that replaced it.
  await waitFor(() => expect(document.activeElement?.textContent).toBe('All 2 tasks are shown.'));

  fireEvent.change(screen.getByLabelText('Priority'), { target: { value: 'high' } });
  await screen.findByText('No matching tasks');
  expect(window.location.search).toBe('?priority=high');
  expect(requests.some(({ route }) => route.includes(everyones))).toBe(false);
  press('Show my unfinished tasks');
  await screen.findByRole('link', { name: 'Task 1' });
  expect(window.location.search).toBe('');

  fireEvent.change(screen.getByLabelText('End date'), { target: { value: 'soon' } });
  await screen.findByRole('link', { name: 'Task 3' });
  expect(window.location.search).toBe('?dueSoon=true');
});

const renderBoard = (role: 'manager' | 'member', answers = {}) =>
  renderPage(
    <OrganizationGate>
      <ProjectTasks project={project()} />
    </OrganizationGate>,
    { ...signedIn(role), ...answers },
  );
const projectTasks = 'GET /orgs/halden/tasks?project=portal&limit=100';

test('the project loads every page, says how far it is, and can go on after a problem', async () => {
  let broken = true;
  renderBoard('member', {
    [projectTasks]: pages([task(1)], 'two'),
    [`${projectTasks}&cursor=two`]: () =>
      broken ? failure(403, 'NO', 'Not now.')() : pages([task(2)])(),
  });
  await screen.findByText('Not now.');
  screen.getByText('1 of 2 tasks loaded.');
  screen.getByRole('link', { name: 'Task 1' });
  broken = false;
  press('Load the rest');
  await screen.findByRole('link', { name: 'Task 2' });
  expect(screen.queryByText(/loaded\./)).toBeNull();
});

test('the board offers only allowed steps, moves by keyboard and keeps the focus on the card', async () => {
  goTo('/?view=board');
  let now = task(1, { status: 'in_progress' });
  const { requests } = renderBoard('member', {
    [projectTasks]: () => pages([now, task(2, { owner: priya })])(),
    [`POST /orgs/halden/tasks/${now.id}/status`]: () => {
      now = { ...now, status: 'in_review', version: 2 };
      return json(now)();
    },
  });
  const trigger = await screen.findByRole('button', { name: 'Move Task 1' });
  // Not my task: a member cannot move it.
  expect(screen.queryByRole('button', { name: 'Move Task 2' })).toBeNull();
  fireEvent.keyDown(trigger, { key: 'Enter' });
  const items = await screen.findAllByRole('menuitem');
  expect(items.map((item) => item.textContent)).toEqual(['Send to review', 'Move back to To do']);
  fireEvent.click(items[0]!);

  await screen.findByText('Moved to In review: Task 1');
  expect(requests.find(({ body }) => body)?.body).toEqual({ status: 'in_review', version: 1 });
  const column = screen.getByRole('region', { name: /In review/ });
  const card = within(column).getByRole('button', { name: 'Move Task 1' });
  await waitFor(() => expect(document.activeElement).toBe(card));
});

const author = ({ id, name }: Person) => ({ id, name });
const comment = (n: number, more: Partial<Comment> = {}): Comment => ({
  id: id(300 + n),
  author: author(jun),
  body: `Comment ${n}`,
  createdAt: '2026-12-24T10:00:00.000Z',
  edited: false,
  mine: true,
  version: 1,
  ...more,
});
const address = `/orgs/halden/tasks/${task(1).id}`;
const renderTask = (role: 'manager' | 'member', answers: Record<string, () => Response>) =>
  renderPage(
    <OrganizationGate>
      <TaskPage />
    </OrganizationGate>,
    {
      ...signedIn(role),
      [`GET ${address}`]: json(task(1)),
      [`GET ${address}/comments?limit=100`]: json({ comments: [], next: null }),
      [`GET ${address}/history?limit=20`]: json({ events: [], next: null }),
      'GET /orgs/halden/projects/portal': json(project()),
      ...answers,
    },
  );

test('a member who does not own the task sees where it is, without controls', async () => {
  renderTask('member', { [`GET ${address}`]: json(task(1, { owner: priya })) });
  await screen.findByText('Only Priya Nair, a manager or an admin can move this task.');
  expect(screen.queryByRole('button', { name: 'Start the task' })).toBeNull();
  expect(screen.queryByRole('button', { name: /^Edit/ })).toBeNull();
  screen.getByRole('button', { name: 'Add the comment' });
});

test('a task waits for the finding it fixes, and says so', async () => {
  const findings = { open: 1, worst: 'critical', conflictOn: '2026-12-15' } as const;
  renderTask('manager', {
    [`GET ${address}`]: json(task(1, { status: 'in_review', findings })),
    [`GET /orgs/halden/findings?task=${id(201)}`]: json({
      findings: [listedFinding(6, { severity: 'critical' })],
      next: null,
    }),
  });
  await screen.findByText(/This task fixes 1 open finding\. It can be marked as done once/);
  expect(screen.queryByRole('button', { name: 'Mark as done' })).toBeNull();
  screen.getByRole('button', { name: 'Move back to In progress' });
  const linked = await screen.findByRole('table', { name: 'Findings this task fixes' });
  within(linked).getByRole('link', { name: 'Finding 6' });
});

test('a task of a project that ended offers no changes', async () => {
  const ended = task(1, { project: { slug: 'portal', name: 'Portal', status: 'completed' } });
  renderTask('manager', { [`GET ${address}`]: json(ended) });
  await screen.findByText(/Portal is completed/);
  await screen.findByText('No comments.');
  expect(screen.queryAllByRole('button')).toEqual([]);
});

test('an owner who lost access is marked, and a manager can choose another one', async () => {
  const { requests } = renderTask('manager', {
    [`GET ${address}`]: json(task(1, { owner: { ...mara, id: id(8), active: false } })),
    [`PATCH ${address}`]: json(task(1, { owner: priya, version: 2 })),
  });
  await screen.findByText('No longer has access');
  press('Choose a new owner');
  fireEvent.change(await screen.findByLabelText('Owner'), { target: { value: priya.id } });
  press('Save the task');
  await screen.findByText('Task saved.');
  expect(requests.find(({ body }) => body)?.body).toMatchObject({ ownerId: priya.id, version: 1 });
});

test('after a clash the typed text stays, the other change is shown and saving works', async () => {
  let saved = task(1, { description: 'Old' });
  const { requests } = renderTask('manager', {
    [`GET ${address}`]: () => json(saved)(),
    [`PATCH ${address}`]: () => {
      if (saved.version > 1) return json({ ...saved, title: 'Mine', version: 3 })();
      saved = { ...saved, title: 'Theirs', priority: 'urgent', version: 2 };
      return clashed();
    },
  });
  fireEvent.click(await screen.findByRole('button', { name: 'Edit the task' }));
  fireEvent.change(await screen.findByLabelText('Title'), { target: { value: 'Mine' } });
  press('Save the task');

  await screen.findByText(/What you typed is still here/);
  await screen.findByText('Priority, as someone else saved it');
  const dialog = within(screen.getByRole('dialog'));
  dialog.getByText('Theirs');
  expect(dialog.queryByText('Description, as someone else saved it')).toBeNull();
  expect(dialog.getByLabelText<HTMLInputElement>('Title').value).toBe('Mine');
  expect(dialog.getByLabelText<HTMLSelectElement>('Priority').value).toBe('urgent');

  press('Save the task');
  await screen.findByText('Task saved.');
  expect(requests.findLast(({ body }) => body)?.body).toMatchObject({
    title: 'Mine',
    priority: 'urgent',
    description: 'Old',
    version: 2,
  });
});

test('an open form keeps its version when the page behind it loads a newer task', async () => {
  let saved = task(1, { title: 'Old' });
  const { requests } = renderTask('manager', {
    [`GET ${address}`]: () => json(saved)(),
    [`PATCH ${address}`]: clashed,
  });
  fireEvent.click(await screen.findByRole('button', { name: 'Edit the task' }));
  fireEvent.change(await screen.findByLabelText('Priority'), { target: { value: 'urgent' } });

  saved = { ...saved, title: 'Theirs', version: 2 };
  // What the browser says when someone comes back to this tab.
  window.dispatchEvent(new Event('visibilitychange'));
  await screen.findByText('Theirs');
  press('Save the task');
  await screen.findByText(/What you typed is still here/);
  // With version 2 the API would have accepted the old title.
  expect(requests.find(({ body }) => body)?.body).toMatchObject({ title: 'Old', version: 1 });
});

test('an end date before the start date is refused at the field, without asking the API', async () => {
  const { requests } = renderTask('manager', {});
  fireEvent.click(await screen.findByRole('button', { name: 'Edit the task' }));
  fireEvent.change(await screen.findByLabelText('End date'), { target: { value: '2026-11-30' } });
  press('Save the task');
  await screen.findByText('The end date must not be before the start date.');
  expect(requests.every(({ body }) => body === undefined)).toBe(true);
});

test('a step that someone else took first is explained, and the task is shown as it is', async () => {
  let now = task(1);
  renderTask('member', {
    [`GET ${address}`]: () => json(now)(),
    [`POST ${address}/status`]: () => {
      now = { ...now, status: 'in_progress', version: 2 };
      return clashed();
    },
  });
  fireEvent.click(await screen.findByRole('button', { name: 'Start the task' }));
  await screen.findByText(/Someone else changed this task first/);
  await screen.findByRole('button', { name: 'Send to review' });
});

test('the history says when someone has another name today', async () => {
  const event = {
    id: id(1),
    at: '2026-12-24T10:00:00.000Z',
    actor: 'Mara Lindqvist',
    actorNow: 'Jun Park',
    action: 'comment.added',
    changes: {},
    reason: null,
  };
  renderTask('member', {
    [`GET ${address}/history?limit=20`]: json({ events: [event], next: null }),
  });
  const name = await screen.findByText('Mara Lindqvist');
  expect(name.closest('li')!.textContent).toContain(
    'Mara Lindqvist (now called Jun Park) added a comment.',
  );
});

test('comments: text stays text, only my own can change, deleted ones say so', async () => {
  const { requests } = renderTask('member', {
    [`GET ${address}/comments?limit=100`]: json({
      comments: [
        comment(1, { body: '<b>one</b>\ntwo' }),
        comment(2, { author: author(mara), mine: false }),
        comment(3, { author: author(priya), mine: false, body: null }),
      ],
      next: null,
    }),
    [`POST ${address}/comments`]: json(comment(4, { body: 'New one' })),
    [`DELETE /orgs/halden/comments/${id(301)}`]: empty,
  });
  await screen.findByText(/<b>one<\/b>/);
  screen.getByText('This comment was deleted.');
  expect(screen.getAllByRole('button', { name: 'Edit your comment' })).toHaveLength(1);

  press('Add the comment');
  await screen.findByText('Write something first.');
  fireEvent.change(screen.getByLabelText('New comment'), { target: { value: 'New one' } });
  press('Add the comment');
  await screen.findByText('Comment added.');
  expect(requests.find(({ body }) => body)?.body).toEqual({ body: 'New one' });
  expect(screen.getByLabelText<HTMLTextAreaElement>('New comment').value).toBe('');

  fireEvent.click(screen.getAllByRole('button', { name: 'Delete your comment' })[0]!);
  press('Delete the comment');
  await waitFor(() => expect(screen.getAllByText('This comment was deleted.')).toHaveLength(2));
});

test('a comment deleted in another tab keeps my text until I cancel', async () => {
  let body: string | null = 'First';
  renderTask('member', {
    [`GET ${address}/comments?limit=100`]: () =>
      json({ comments: [comment(1, { body })], next: null })(),
    [`PATCH /orgs/halden/comments/${id(301)}`]: () => {
      body = null;
      return failure(409, 'COMMENT_DELETED', 'This comment was deleted.')();
    },
  });
  fireEvent.click(await screen.findByRole('button', { name: 'Edit your comment' }));
  fireEvent.change(screen.getByLabelText('Your comment'), { target: { value: 'Better' } });
  press('Save the comment');
  await screen.findByText('This comment was deleted.');
  expect(screen.getByLabelText<HTMLTextAreaElement>('Your comment').value).toBe('Better');
  press('Cancel');
  await waitFor(() =>
    expect(screen.queryByRole('button', { name: 'Edit your comment' })).toBeNull(),
  );
  screen.getByText('This comment was deleted.');
});

const written = (label: string) => screen.getByLabelText<HTMLTextAreaElement>(label).value;
const write = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

test('a comment that is not sent is there again after another page, until it is sent', async () => {
  const answers = { [`POST ${address}/comments`]: json(comment(4, { body: 'Half a thought' })) };
  renderTask('member', answers);
  await screen.findByText('No comments yet. Ask a question or say how it is going.');
  write('New comment', 'Half a thought');
  cleanup();

  const { requests } = renderTask('member', answers);
  await screen.findByText('You typed this before. Nobody else can see it yet.');
  expect(written('New comment')).toBe('Half a thought');
  press('Add the comment');
  await screen.findByText('Comment added.');
  expect(requests.find(({ body }) => body)?.body).toEqual({ body: 'Half a thought' });
  expect(written('New comment')).toBe('');
  expect(screen.queryByText(/^You typed this before/)).toBeNull();
  expect(hasDrafts()).toBe(false);
});

test('somebody else who signs in never sees what the last person typed', async () => {
  const { client } = renderTask('member', {});
  await screen.findByText('No comments yet. Ask a question or say how it is going.');
  write('New comment', 'Half a thought');
  const me = client.getQueryData<Me>(['me'])!;
  // In another tab. This one hears it when it asks again who is signed in.
  client.setQueryData(['me'], {
    ...me,
    user: { ...me.user, id: id(901), name: mara.name },
    organizations: me.organizations.map((one) => ({ ...one, membershipId: mara.id })),
  });
  await waitFor(() => expect(written('New comment')).toBe(''));
  expect(hasDrafts()).toBe(false);
});

test('a changed comment is there again too, and Cancel gives it up', async () => {
  const answers = {
    [`GET ${address}/comments?limit=100`]: json({
      comments: [comment(1), comment(2)],
      next: null,
    }),
  };
  renderTask('member', answers);
  fireEvent.click((await screen.findAllByRole('button', { name: 'Edit your comment' }))[0]!);
  write('Your comment', 'Better words');
  cleanup();

  renderTask('member', answers);
  expect((await screen.findByLabelText<HTMLTextAreaElement>('Your comment')).value).toBe(
    'Better words',
  );
  expect(written('New comment')).toBe('');
  press('Cancel');
  await screen.findByText('Comment 1');
  expect(hasDrafts()).toBe(false);
});

test('a changed comment that comes back does not undo a later change', async () => {
  let saved = comment(1);
  const answers = {
    [`GET ${address}/comments?limit=100`]: () => json({ comments: [saved], next: null })(),
    [`PATCH /orgs/halden/comments/${id(301)}`]: () => clashed(),
  };
  renderTask('member', answers);
  fireEvent.click(await screen.findByRole('button', { name: 'Edit your comment' }));
  write('Your comment', 'Better words');
  cleanup();

  // From another tab, while this one showed another page.
  saved = comment(1, { body: 'Other words', version: 2 });
  const { requests } = renderTask('member', answers);
  await screen.findByLabelText('Your comment');
  press('Save the comment');
  await screen.findByText('Comment, as someone else saved it');
  screen.getByText('Other words');
  expect(requests.find(({ body }) => body)?.body).toEqual({ body: 'Better words', version: 1 });
  expect(written('Your comment')).toBe('Better words');
  press('Save the comment');
  await waitFor(() =>
    expect(requests.filter(({ body }) => body)[1]?.body).toEqual({
      body: 'Better words',
      version: 2,
    }),
  );
});

test('a task that is not there, or not mine to see, is the normal not-found page', async () => {
  renderTask('member', { [`GET ${address}`]: failure(404, 'NOT_FOUND', 'x') });
  await screen.findByRole('heading', { name: "We couldn't find this page" });
});

const mine = 'GET /orgs/halden/tasks?owner=me&unfinished=true';
const showTasks = (answers: Record<string, () => Response>) =>
  renderPage(
    <OrganizationGate>
      <Tasks />
    </OrganizationGate>,
    {
      ...signedIn('member'),
      'GET /orgs/halden/projects?status=active': json({ projects: [], next: null }),
      'GET /orgs/halden/projects?status=completed': json({ projects: [], next: null }),
      'GET /orgs/halden/projects?status=archived': json({ projects: [], next: null }),
      ...answers,
    },
  );
const heading = (name: string) => screen.getByRole('columnheader', { name });

test('a heading sorts, and the address keeps the order', async () => {
  showTasks({
    [mine]: pages([task(1)]),
    [`${mine}&sort=-priority`]: pages([task(2)]),
    [`${mine}&sort=priority`]: pages([task(3)]),
    'GET /orgs/halden/tasks?owner=me&unfinished=true&late=true&sort=priority': pages([]),
  });
  await screen.findByRole('link', { name: task(1).title });
  expect(heading('Ends').getAttribute('aria-sort')).toBe('ascending');
  expect(heading('Priority').getAttribute('aria-sort')).toBeNull();
  expect(within(heading('Status')).queryByRole('button')).toBeNull();
  expect(within(heading('Priority')).getByRole('button').title).toBe('Sort by: Highest priority');

  press('Priority');
  await screen.findByRole('link', { name: task(2).title });
  expect(window.location.search).toBe('?sort=-priority');
  expect(heading('Priority').getAttribute('aria-sort')).toBe('descending');
  expect(heading('Ends').getAttribute('aria-sort')).toBeNull();
  press('Priority');
  await screen.findByRole('link', { name: task(3).title });
  expect(heading('Priority').getAttribute('aria-sort')).toBe('ascending');

  // Clearing the filters is not about the order.
  fireEvent.change(screen.getByLabelText('End date'), { target: { value: 'late' } });
  fireEvent.click(await screen.findByRole('button', { name: 'Show my unfinished tasks' }));
  await screen.findByRole('link', { name: task(3).title });
  expect(window.location.search).toBe('?sort=priority');
  fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'endsOn' } });
  await screen.findByRole('link', { name: task(1).title });
  expect(window.location.search).toBe('');
});

test('an order alone is no filter, and a made up one is ignored', async () => {
  goTo('/?sort=title');
  showTasks({ [`${mine}&sort=title`]: pages([]) });
  await screen.findByText('You have no unfinished tasks');
  expect(screen.queryByRole('button', { name: 'Download as CSV' })).toBeNull();
  expect(readFilters(new URLSearchParams('sort=status')).sort).toBe('endsOn');
});

test('the file has the filters and the order of the page', async () => {
  const names = catchDownloads();
  goTo('/?sort=-title');
  const route = 'POST /orgs/halden/tasks/export?owner=me&unfinished=true&sort=-title';
  const { requests } = showTasks({
    [`${mine}&sort=-title`]: pages([task(1)]),
    [route]: file('tasks-halden-2026-12-25.csv', 1200),
  });
  fireEvent.click(await screen.findByRole('button', { name: 'Download as CSV' }));
  await screen.findByText('Downloaded 1,200 tasks.');
  expect(names).toEqual(['tasks-halden-2026-12-25.csv']);
  expect(requests.filter(({ route: one }) => one === route)).toHaveLength(1);
});

test('a file that is cut or refused says so, until the list changes', async () => {
  const names = catchDownloads();
  const answers = {
    [mine]: pages([task(1)]),
    [`${mine}&sort=title`]: pages([task(2)]),
    'POST /orgs/halden/tasks/export?owner=me&unfinished=true': file('a.csv', 10_000, true),
    'POST /orgs/halden/tasks/export?owner=me&unfinished=true&sort=title': failure(
      429,
      'TOO_MANY',
      'Too many attempts. Wait a while and try again.',
    ),
  };
  showTasks(answers);
  fireEvent.click(await screen.findByRole('button', { name: 'Download as CSV' }));
  await screen.findByText(/^The file has only the first 10,000 tasks\./);
  press('Task');
  await screen.findByRole('link', { name: task(2).title });
  expect(screen.queryByText(/^The file has only/)).toBeNull();
  press('Download as CSV');
  await screen.findByText('Too many attempts. Wait a while and try again.');
  expect(names).toEqual(['a.csv']);
});

const ended = Object.fromEntries(
  ['completed', 'archived'].map((status) => [
    `GET /orgs/halden/projects?status=${status}`,
    json({ projects: [], next: null }),
  ]),
);

test('a manager adds a task from the list, and nothing typed is lost when the project changes', async () => {
  const other = project({ id: id(101), slug: 'api', name: 'Reports API', people: [mara, priya] });
  const portal = project({ slug: 'portal', name: 'Customer portal', people: [mara, jun] });
  const listed = [portal, other].map(({ members: _m, teams: _t, people: _p, ...row }) => row);
  const { requests } = renderPage(
    <OrganizationGate>
      <Tasks />
    </OrganizationGate>,
    {
      ...signedIn('manager'),
      'GET /orgs/halden/tasks?owner=me&unfinished=true': pages([]),
      ...ended,
      'GET /orgs/halden/projects?status=active': json({ projects: listed, next: null }),
      'GET /orgs/halden/projects/portal': json(portal),
      'GET /orgs/halden/projects/api': json(other),
      'POST /orgs/halden/projects/api/tasks': json(task(9)),
    },
  );
  fireEvent.click(await screen.findByRole('button', { name: 'New task' }));
  // The first dialog says that it is loading, and the form takes its place.
  await screen.findByLabelText('Title');
  const dialog = within(screen.getByRole('dialog'));
  const field = (name: string) => dialog.getByLabelText<HTMLInputElement>(name);
  fireEvent.change(field('Title'), { target: { value: 'Check exports' } });
  fireEvent.change(field('Owner'), { target: { value: jun.id } });
  fireEvent.change(field('Project'), { target: { value: 'api' } });
  // Jun cannot own a task there.
  await waitFor(() => expect(field('Owner').value).toBe(mara.id));
  expect(field('Title').value).toBe('Check exports');
  fireEvent.change(field('End date'), { target: { value: '2099-01-01' } });
  press('Create the task');
  await waitFor(() =>
    expect(requests.find(({ route }) => route.startsWith('POST'))).toMatchObject({
      route: 'POST /orgs/halden/projects/api/tasks',
      body: { title: 'Check exports', ownerId: mara.id },
    }),
  );
});

test('a member is not offered a new task', async () => {
  renderPage(
    <OrganizationGate>
      <Tasks />
    </OrganizationGate>,
    {
      ...signedIn('member'),
      ...ended,
      'GET /orgs/halden/projects?status=active': json({ projects: [], next: null }),
      'GET /orgs/halden/tasks?owner=me&unfinished=true': pages([]),
    },
  );
  await screen.findByText('You have no unfinished tasks');
  expect(screen.queryByRole('button', { name: 'New task' })).toBeNull();
});
