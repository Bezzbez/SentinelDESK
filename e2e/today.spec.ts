import { expect, test } from '@playwright/test';
import { checkLayout, createPeople, invite } from './helpers';

const tag = `today-${Date.now().toString(36)}`;
const mail = (who: string) => `${who}-${tag}@halden.example`;
const home = `/o/${tag}`;
const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

test('people see what needs them, are told about it, and find out who did what', async ({
  browser,
}, info) => {
  test.setTimeout(210_000);
  const { problems, join, createOrganization } = createPeople(browser, 'Halden Today');
  await createOrganization(mail('pat'), tag, mail('mara'));
  const { page: mara } = await join(mail('mara'), 'Mara Lindqvist');
  await mara.goto(`${home}/people`);
  await invite(mara, mail('tomas'), /manager/i);
  await invite(mara, mail('jun'), /member/i);
  const { page: tomas } = await join(mail('tomas'), 'Tomas Adeyemi');
  const { page: jun } = await join(mail('jun'), 'Jun Park');
  await jun.setViewportSize({ width: 390, height: 844 });

  // Where everyone starts, before there is any work.
  await expect(jun.getByRole('heading', { level: 1, name: 'Needs attention today' })).toBeVisible();
  await expect(jun.getByText('Nothing needs attention')).toBeVisible();

  await tomas.goto(`${home}/projects`);
  await tomas.getByRole('button', { name: 'New project' }).first().click();
  await tomas.getByLabel('Name', { exact: true }).fill('Customer portal');
  await tomas.getByRole('checkbox', { name: 'Jun Park' }).check();
  await tomas.getByRole('button', { name: 'Create the project' }).click();
  await expect(tomas.getByRole('heading', { level: 1, name: 'Customer portal' })).toBeVisible();
  const project = new URL(tomas.url()).pathname;
  for (const [title, from, to] of [
    ['Revoke old sessions', -9, -2],
    ['Write the release notes', -1, 1],
    ['Plan the next version', 0, 30],
  ] as const) {
    await tomas.getByRole('button', { name: 'New task' }).first().click();
    await tomas.getByLabel('Title').fill(title);
    await tomas.getByLabel('Owner').selectOption({ label: 'Jun Park' });
    await tomas.getByLabel('Start date').fill(day(from));
    await tomas.getByLabel('End date').fill(day(to));
    await tomas.getByRole('button', { name: 'Create the task' }).click();
    await expect(tomas.getByRole('dialog')).toHaveCount(0);
  }

  // The owner, on a phone: what is late comes first, and the bell says what is new.
  await jun.goto(home);
  await expect(
    jun.getByRole('list', { name: 'Needs attention today' }).getByRole('link'),
  ).toHaveText(['Revoke old sessions']);
  await expect(jun.getByRole('list', { name: 'Your next tasks' }).getByRole('link')).toHaveText([
    'Write the release notes',
    'Plan the next version',
  ]);
  const bell = (name: string) =>
    jun.getByRole('link', { name, exact: true }).filter({ visible: true });
  // The API looks every minute for what is late or due soon, so two reminders come on their own.
  await expect(async () => {
    await jun.reload();
    await expect(bell('Notifications, 5 unread')).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 80_000 });
  await bell('Notifications, 5 unread').click();
  await expect(jun.getByText('Tomas Adeyemi assigned this to you')).toHaveCount(3);
  await jun.getByRole('link', { name: 'Revoke old sessions' }).first().click();
  await expect(jun.getByRole('heading', { level: 1, name: 'Revoke old sessions' })).toBeVisible();
  await expect(bell('Notifications, 4 unread')).toBeVisible();
  await jun.getByRole('button', { name: 'Start the task' }).click();
  await expect(jun.locator('[aria-current=step]')).toHaveText('In progress');
  await bell('Notifications, 4 unread').click();
  await jun.getByRole('button', { name: 'Mark all as read' }).click();
  await expect(bell('Notifications')).toBeVisible();

  // One that arrives while the list is open is offered, and shown when he asks.
  await jun.clock.install();
  await jun.goto(`${home}/notifications`);
  await expect(jun.getByText('Tomas Adeyemi assigned this to you')).toHaveCount(3);
  await tomas.goto(`${home}/tasks?owner=everyone`);
  await tomas.getByRole('link', { name: 'Write the release notes' }).click();
  // Browser tabs carry the names, also when moving between pages and back to one seen before.
  await expect(tomas).toHaveTitle('Write the release notes · SentinelDesk');
  await tomas.getByRole('link', { name: 'Customer portal' }).first().click();
  await expect(tomas).toHaveTitle('Customer portal · SentinelDesk');
  await tomas.goBack();
  await expect(tomas).toHaveTitle('Write the release notes · SentinelDesk');
  await tomas.getByLabel('New comment').fill('Please mention the new search.');
  await tomas.getByRole('button', { name: 'Add the comment' }).click();
  await expect(tomas.getByText('Please mention the new search.')).toBeVisible();
  await tomas.getByRole('link', { name: 'Projects', exact: true }).first().click();
  await expect(tomas).toHaveTitle('Projects · SentinelDesk');
  await jun.clock.fastForward('01:01');
  await jun.getByRole('button', { name: 'Show new notifications' }).click();
  await expect(jun.getByText('Tomas Adeyemi commented')).toBeVisible();
  await expect(jun.getByRole('button', { name: 'Show new notifications' })).toHaveCount(0);

  // Each number leads to the list that it counts.
  await tomas.goto(home);
  await tomas.getByRole('link', { name: /^1 at risk/ }).click();
  await expect(tomas).toHaveURL(/status=at-risk/);
  await expect(
    tomas.getByRole('list', { name: 'Projects at risk' }).getByRole('listitem'),
  ).toHaveCount(1);
  await tomas.goto(home);
  await expect(tomas.getByText('Revoke old sessions').first()).toBeVisible();
  for (const [name, tasks] of [
    [/^3 unfinished tasks/, 3],
    [/^1 task ending soon/, 1],
  ] as const) {
    await tomas.goto(home);
    await tomas.getByRole('link', { name }).click();
    await expect(tomas).toHaveURL(/\/tasks\?/);
    await expect(tomas.getByRole('row').getByRole('link')).toHaveCount(tasks);
  }

  // The new pages, with something on them, at every supported width.
  for (const [page, name, path] of [
    [mara, 'home-admin', ''],
    [jun, 'home-member', ''],
    [jun, 'notifications', '/notifications'],
    [mara, 'audit', '/audit'],
    [mara, 'tasks-soon', '/tasks?owner=everyone&dueSoon=true'],
    [mara, 'projects-at-risk', '/projects?status=at-risk'],
    [mara, 'people', '/people'],
  ] as const) {
    await page.goto(home + path);
    await checkLayout(page, name, info);
  }

  // Pages arrive gently and the marker follows, unless this person has turned motion off.
  await mara.goto(home);
  const menu = mara.getByRole('navigation', { name: 'Main' }).filter({ visible: true });
  const moving = () => mara.evaluate(() => document.getAnimations().length);
  const go = (name: string) =>
    menu.getByRole('link', { name }).evaluate((link: HTMLElement) => {
      link.click();
      // Counted from the first frame on, because it is over in a fifth of a second.
      return new Promise<string[]>((resolve) => {
        const seen = new Set<string>();
        const until = performance.now() + 700;
        const look = () => {
          for (const animation of document.getAnimations()) {
            const { target, pseudoElement } = animation.effect as KeyframeEffect;
            // React hides the browser's picture of the whole page with ones that take no time.
            if (!animation.effect?.getComputedTiming().duration) continue;
            const { animationName, transitionProperty } = animation as CSSAnimation & CSSTransition;
            const what = animationName ?? transitionProperty ?? 'from a script';
            seen.add(`${what} on ${target?.nodeName}${pseudoElement ?? ''}`);
          }
          if (performance.now() < until) requestAnimationFrame(look);
          else resolve([...seen]);
        };
        look();
      });
    });
  for (const [motion, names] of [
    ['no-preference', ['Settings', 'Tasks', 'Command center']],
    ['reduce', ['Audit trail', 'Projects']],
  ] as const) {
    await mara.emulateMedia({ reducedMotion: motion });
    for (const name of names) {
      const seen = await go(name);
      if (motion === 'reduce') expect(seen, `${name} without motion`).toEqual([]);
      else expect(seen, `${name} with motion`).not.toEqual([]);
      await expect.poll(moving).toBe(0);
      const link = menu.getByRole('link', { name });
      await expect(link).toHaveAttribute('aria-current', 'page');
      const marker = await menu.locator('> span').boundingBox();
      expect(marker, `the marker is on ${name}`).toEqual(await link.boundingBox());
    }
  }
  await mara.emulateMedia({ reducedMotion: null });

  // The trail: everything for the admin, projects for the manager, their own for the member.
  const trail = (page: typeof mara) => page.getByRole('table', { name: 'Audit trail' });
  await mara.goto(`${home}/audit`);
  await expect(trail(mara)).toContainText(`invited ${mail('jun')} as a member`);
  await expect(trail(mara)).toContainText('changed the status from To do to In progress');
  await mara.getByLabel('Kind of record').selectOption({ label: 'Team' });
  await expect(mara.getByText('No matching changes')).toBeVisible();
  await tomas.goto(`${home}/audit`);
  await expect(trail(tomas)).toContainText('created the project');
  await expect(trail(tomas)).not.toContainText(/invited/i);
  await jun.goto(`${home}/audit`);
  await expect(trail(jun)).toContainText('Revoke old sessions');
  await expect(trail(jun)).not.toContainText('Tomas');

  // Taken out of the project, Jun sees no trace of its names anywhere.
  await tomas.goto(project);
  await tomas.getByRole('button', { name: 'Actions for Customer portal' }).click();
  await tomas.getByRole('menuitem', { name: 'Manage access' }).click();
  await tomas.getByRole('checkbox', { name: 'Jun Park' }).uncheck();
  await tomas.getByRole('button', { name: 'Save the access' }).click();
  await expect(tomas.getByRole('dialog')).toHaveCount(0);
  await jun.goto(`${home}/notifications`);
  await expect(jun.getByRole('heading', { name: 'No notifications' })).toBeVisible();
  await jun.goto(`${home}/audit`);
  await expect(trail(jun)).toContainText('Deleted, or not open to you');
  await expect(jun.locator('main')).not.toContainText(/Revoke old sessions|Customer portal/);
  await jun.goto(home);
  await expect(jun.getByText('Nothing needs attention')).toBeVisible();

  expect(problems).toEqual([]);
});
