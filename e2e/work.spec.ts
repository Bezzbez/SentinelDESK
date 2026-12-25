import { expect, test } from '@playwright/test';
import { checkLayout, createPeople, invite } from './helpers';

const tag = `work-${Date.now().toString(36)}`;
const mail = (who: string) => `${who}-${tag}@halden.example`;
const home = `/o/${tag}`;

/** A day counted from today, as a date field takes it. */
const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

test('a manager plans work, and its owner finishes it', async ({ browser }, info) => {
  test.setTimeout(150_000);
  const { problems, join, createOrganization } = createPeople(browser, 'Halden Work');
  await createOrganization(mail('pat'), tag, mail('mara'));
  const { page: mara } = await join(mail('mara'), 'Mara Lindqvist');
  await mara.goto(`${home}/people`);
  await invite(mara, mail('tomas'), /manager/i);
  await invite(mara, mail('jun'), /member/i);
  await invite(mara, mail('leo'), /member/i);
  const { page: tomas } = await join(mail('tomas'), 'Tomas Adeyemi');
  const { page: jun } = await join(mail('jun'), 'Jun Park');
  const { page: leo } = await join(mail('leo'), 'Leo Brandt');

  /** The addresses of the projects by width. Each ends in a few random letters. */
  const addresses = new Map<number, string>();
  // docs/milestones/2: the same journey on a laptop and on a phone.
  for (const [width, height] of [
    [1366, 768],
    [390, 844],
  ] as const) {
    const project = `Portal at ${width}`;
    const title = `Billing history at ${width}`;
    for (const page of [tomas, jun, leo]) await page.setViewportSize({ width, height });

    await tomas.goto(`${home}/projects`);
    await tomas.getByRole('button', { name: 'New project' }).first().click();
    await tomas.getByLabel('Name', { exact: true }).fill(project);
    await tomas.getByLabel('Summary').fill('Account pages and faster search');
    await tomas.getByRole('checkbox', { name: 'Jun Park' }).check();
    await tomas.getByRole('button', { name: 'Create the project' }).click();
    await expect(tomas.getByRole('heading', { level: 1, name: project })).toBeVisible();
    const projectAddress = new URL(tomas.url()).pathname;
    expect(projectAddress).toMatch(new RegExp(`^${home}/projects/portal-at-${width}-[a-z0-9]{4}$`));
    addresses.set(width, projectAddress);

    // The end date must not come before the start date.
    await tomas.getByRole('button', { name: 'New task' }).first().click();
    await tomas.getByLabel('Title').fill(title);
    await tomas.getByLabel('Owner').selectOption({ label: 'Jun Park' });
    await expect(tomas.getByLabel('Owner').getByText('Leo Brandt')).toHaveCount(0);
    await tomas.getByLabel('Start date').fill(day(-3));
    await tomas.getByLabel('End date').fill(day(-4));
    await tomas.getByRole('button', { name: 'Create the task' }).click();
    await expect(tomas.getByLabel('End date')).toHaveAttribute('aria-invalid', 'true');
    await tomas.getByLabel('End date').fill(day(9));
    await tomas.getByRole('button', { name: 'Create the task' }).click();
    await expect(tomas.getByRole('dialog')).toHaveCount(0);
    await expect(tomas.getByRole('link', { name: title })).toBeVisible();

    // The owner finds it under their own tasks and takes it to Done, one step at a time.
    await jun.goto(`${home}/tasks`);
    await jun.getByRole('link', { name: title }).click();
    await expect(jun.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await expect(jun.getByRole('button', { name: 'Edit the task' })).toHaveCount(0);
    for (const [step, status] of [
      ['Start the task', 'In progress'],
      ['Send to review', 'In review'],
      ['Mark as done', 'Done'],
    ] as const) {
      await jun.getByRole('button', { name: step }).click();
      await expect(jun.locator('[aria-current=step]')).toHaveText(status);
    }
    await jun.getByLabel('New comment').fill('Ready.\n<b>Not bold</b>');
    await jun
      .getByRole('button', { name: /comment/i })
      .last()
      .click();
    await expect(jun.getByText('<b>Not bold</b>')).toBeVisible();
    await expect(
      jun.getByText('Jun Park changed the status from In review to Done.'),
    ).toBeVisible();

    // The manager sees it finished.
    await tomas.reload();
    await expect(tomas.getByText('1 of 1 task done').first()).toBeVisible();

    // Someone outside the project cannot find it, also not with the exact address.
    await leo.goto(`${home}/projects`);
    await expect(leo.getByRole('heading', { level: 1, name: 'Projects' })).toBeVisible();
    await expect(leo.getByText(project)).toHaveCount(0);
    for (const address of [projectAddress, new URL(jun.url()).pathname]) {
      await leo.goto(address);
      await expect(leo.getByRole('heading', { name: "We couldn't find this page" })).toBeVisible();
    }
  }

  const portal = addresses.get(1366)!;

  // Two people save the same task: the second one keeps their text and is told.
  await jun.setViewportSize({ width: 1366, height: 768 });
  await tomas.setViewportSize({ width: 1366, height: 768 });
  const taskAddress = new URL(jun.url()).pathname;
  for (const page of [tomas, mara]) {
    await page.goto(taskAddress);
    await page.getByRole('button', { name: 'Edit the task' }).click();
  }
  await tomas.getByLabel('Title').fill('Title from Tomas');
  await tomas.getByRole('button', { name: /^Save/ }).click();
  await expect(tomas.getByRole('heading', { level: 1, name: 'Title from Tomas' })).toBeVisible();
  await mara.getByRole('textbox', { name: 'Description' }).fill('Text from Mara');
  await mara.getByRole('button', { name: /^Save/ }).click();
  await expect(mara.getByRole('dialog')).toContainText('Someone else saved changes first.');
  await expect(mara.getByRole('textbox', { name: 'Description' })).toHaveValue('Text from Mara');
  await mara.getByRole('button', { name: /^Save/ }).click();
  await expect(mara.getByRole('dialog')).toHaveCount(0);
  await expect(mara.getByRole('heading', { level: 1, name: 'Title from Tomas' })).toBeVisible();
  await expect(mara.getByText('Text from Mara')).toBeVisible();

  // A team opens the project to its people, and leaving the team closes it again.
  await mara.goto(`${home}/people/teams`);
  await mara.getByRole('button', { name: 'New team' }).first().click();
  await mara.getByLabel('Name', { exact: true }).fill('Design');
  await mara.getByRole('checkbox', { name: 'Leo Brandt' }).check();
  await mara.getByRole('button', { name: 'Create the team' }).click();
  await expect(mara.getByRole('dialog')).toHaveCount(0);
  await mara.goto(portal);
  await mara.getByRole('button', { name: 'Actions for Portal at 1366' }).click();
  await mara.getByRole('menuitem', { name: 'Manage access' }).click();
  await mara.getByRole('checkbox', { name: 'Design' }).check();
  await mara.getByRole('button', { name: 'Save the access' }).click();
  await expect(mara.getByRole('dialog')).toHaveCount(0);
  await leo.goto(portal);
  await expect(leo.getByRole('heading', { level: 1, name: 'Portal at 1366' })).toBeVisible();
  await expect(leo.getByRole('button', { name: 'New task' })).toHaveCount(0);

  // Every new page fits every supported width.
  for (const [name, path] of [
    ['projects', `${home}/projects`],
    ['project-list', portal],
    ['project-board', `${portal}?view=board`],
    ['project-timeline', `${portal}?view=timeline`],
    ['tasks', `${home}/tasks?owner=everyone&status=any`],
    ['teams', `${home}/people/teams`],
  ] as const) {
    await mara.goto(path);
    await checkLayout(mara, name, info);
  }
  await mara.goto(taskAddress);
  await checkLayout(mara, 'task', info);

  // On the board a card can be dragged one step at a time. Elsewhere it returns, and nothing opens.
  const board = `${home}/projects/portal-at-1366?view=board`;
  await mara.goto(board);
  const card = 'Billing history at 1366';
  const column = (name: RegExp) => mara.getByRole('region', { name });
  const dragTo = async (name: RegExp) => {
    await mara.getByRole('link', { name: card }).hover();
    await mara.mouse.down();
    const { x, y, width } = (await column(name).boundingBox())!;
    await mara.mouse.move(x + width / 2, y + 30, { steps: 10 });
    await mara.mouse.up();
  };
  await dragTo(/^To do/);
  await expect(column(/^Done/).getByRole('link', { name: card })).toBeVisible();
  for (const name of [/^In progress/, /^In review/, /^Done/]) {
    await dragTo(name);
    await expect(column(name).getByRole('link', { name: card })).toBeVisible();
  }
  expect(new URL(mara.url()).pathname + new URL(mara.url()).search).toBe(board);

  // A completed project stays readable, but nothing in it changes.
  await mara.goto(portal);
  await mara.getByRole('button', { name: 'Actions for Portal at 1366' }).click();
  await mara.getByRole('menuitem', { name: 'Complete the project' }).click();
  await mara.getByRole('dialog').getByRole('button', { name: 'Complete the project' }).click();
  await expect(mara.getByText('This project is completed.')).toBeVisible();
  await expect(mara.getByRole('button', { name: 'New task' })).toHaveCount(0);

  expect(problems).toEqual([]);
});
