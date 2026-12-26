import { expect, test, type Page } from '@playwright/test';
import { createPeople, enterCode, holdDown, invite, linkFor, password, signIn } from './helpers';
import { cutTextOf } from './helpers';

const tag = `actions-${Date.now().toString(36)}`;
const mail = (who: string) => `${who}-${tag}@halden.example`;
const home = `/o/${tag}`;
const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

const dialog = (page: Page) => page.getByRole('dialog');
const press = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).filter({ visible: true }).first().click();
/** Presses the button of the open dialog and waits until it has closed. */
const confirm = async (page: Page, name: string) => {
  await dialog(page).getByRole('button', { name, exact: true }).click();
  await expect(dialog(page)).toHaveCount(0);
};
const choose = async (page: Page, who: string, action: string) => {
  await press(page, `Actions for ${who}`);
  await page.getByRole('menuitem', { name: action, exact: true }).click();
};

/** docs/audit, part 6: the actions whose dialogs were opened there, but never confirmed. */
test('access can be taken away and given back', async ({ browser }) => {
  test.setTimeout(240_000);
  const { problems, join, createOrganization } = createPeople(browser, 'Halden Actions');
  const pat = await createOrganization(mail('pat'), tag, mail('mara'));
  const { page: mara } = await join(mail('mara'), 'Mara Lindqvist');
  await mara.goto(`${home}/people`);
  await invite(mara, mail('leo'), /member/i);
  const { page: leo, app } = await join(mail('leo'), 'Leo Brandt');

  await test.step('ending the sessions of someone signs them out', async () => {
    await mara.reload();
    await choose(mara, 'Leo Brandt', 'End sessions');
    await confirm(mara, 'End the sessions');
    await leo.goto(`${home}/tasks`);
    await expect(leo).toHaveURL(/sign-in/);
    await signIn(leo, mail('leo'));
    await enterCode(leo, app);
    await expect(leo.getByRole('heading', { level: 1, name: 'Tasks' })).toBeVisible();
  });

  await test.step('a suspended person finds nothing, until they are restored', async () => {
    await choose(mara, 'Leo Brandt', 'Suspend');
    await holdDown(dialog(mara).getByRole('button', { name: 'Suspend' }));
    await expect(mara.getByText('Suspended').filter({ visible: true }).first()).toBeVisible();
    await leo.goto(home);
    await expect(leo).toHaveURL(/sign-in/);
    await signIn(leo, mail('leo'));
    await enterCode(leo, app);
    await expect(leo).not.toHaveURL(/sign-in/);
    await leo.goto(home);
    await expect(leo.getByRole('heading', { name: "We couldn't find this page" })).toBeVisible();

    await choose(mara, 'Leo Brandt', 'Restore');
    await confirm(mara, 'Restore');
    await leo.goto(home);
    await expect(
      leo.getByRole('heading', { level: 1, name: 'Needs attention today' }),
    ).toBeVisible();
  });

  await test.step('the same for a whole organization, and only for that one', async () => {
    const other = createPeople(browser, 'Halden Second');
    await other.createOrganization(mail('pia'), `${tag}-b`, mail('mara'));
    // Someone with an account joins with it.
    await mara.goto(await linkFor(mail('mara'), 'invitation'));
    await press(mara, 'Join Halden Second');
    await expect(mara).toHaveURL(new RegExp(`${home}-b$`));
    await press(mara, 'Organization: Halden Second');
    await mara.getByRole('menuitem', { name: /Halden Actions/ }).click();
    await expect(mara).toHaveURL(new RegExp(`${home}$`));

    await pat.reload();
    await choose(pat, 'Halden Actions', 'Suspend');
    await holdDown(dialog(pat).getByRole('button', { name: 'Suspend' }));
    await mara.goto(home);
    await expect(mara.getByRole('heading', { name: "We couldn't find this page" })).toBeVisible();
    await mara.goto(`${home}-b`);
    await expect(
      mara.getByRole('heading', { level: 1, name: 'Needs attention today' }),
    ).toBeVisible();
    await choose(pat, 'Halden Actions', 'Restore');
    await confirm(pat, 'Restore');
    await mara.goto(home);
    await expect(
      mara.getByRole('heading', { level: 1, name: 'Needs attention today' }),
    ).toBeVisible();
    expect(other.problems).toEqual([]);
  });

  await test.step('a new password ends the other sessions, and new recovery codes work', async () => {
    const second = await (await browser.newContext()).newPage();
    await second.goto('/sign-in');
    await signIn(second, mail('leo'));
    await enterCode(second, app);
    await expect(second).toHaveURL(new RegExp(`${home}$`));

    const renewed = `${password} again`;
    await leo.goto('/account');
    await leo.getByLabel('Current password').fill(password);
    await leo.getByLabel('New password').fill(renewed);
    await press(leo, 'Change the password');
    await expect(leo.getByText('You are not signed in anywhere else.')).toBeVisible();
    await second.goto(`${home}/projects`);
    await expect(second).toHaveURL(/sign-in/);

    await press(leo, 'Make new recovery codes');
    await dialog(leo).getByLabel('Your password').fill(renewed);
    await dialog(leo)
      .getByLabel('Code', { exact: true })
      .fill(await app.code());
    await confirm(leo, 'Make new codes');
    const recovery = await leo.locator('form li').first().innerText();
    await leo.getByRole('checkbox', { name: 'I saved these codes in a safe place' }).check();
    await press(leo, 'Done');

    await second.getByLabel('Email').fill(mail('leo'));
    await second.getByLabel('Password', { exact: true }).fill(renewed);
    await press(second, 'Sign in');
    await press(second, 'Use a recovery code instead');
    await second.getByLabel('Recovery code').fill(recovery);
    await press(second, 'Finish signing in');
    await expect(second.getByRole('heading', { level: 1, name: 'Projects' })).toBeVisible();

    // The first device can send the second one away again.
    await leo.reload();
    await press(leo, 'End all others');
    await dialog(leo).getByLabel('Your password').fill(renewed);
    await confirm(leo, 'End all others');
    await second.reload();
    await expect(second).toHaveURL(/sign-in/);
  });
  expect(problems).toEqual([]);
});

test('work can be ended, put away and taken back', async ({ browser }) => {
  let finding = '';
  test.setTimeout(180_000);
  const work = `${tag}-work`;
  const { problems, join, createOrganization } = createPeople(browser, 'Halden Endings');
  await createOrganization(mail('pim'), work, mail('mila'));
  const { page } = await join(mail('mila'), 'Mila Sand');

  await test.step('a comment is changed, then deleted', async () => {
    await page.goto(`/o/${work}/projects`);
    await press(page, 'New project');
    await dialog(page).getByLabel('Name', { exact: true }).fill('Archive me');
    await confirm(page, 'Create the project');
    await expect(page.getByRole('heading', { level: 1, name: 'Archive me' })).toBeVisible();
    const project = page.url();
    await press(page, 'New task');
    await dialog(page).getByLabel('Title').fill('Clean the shelves');
    await dialog(page).getByLabel('End date').fill(day(4));
    await confirm(page, 'Create the task');
    await page.getByRole('link', { name: 'Clean the shelves' }).click();
    await page.getByLabel('New comment').fill('Frist version');
    await press(page, 'Add the comment');
    await press(page, 'Edit your comment');
    await page.getByLabel('Your comment', { exact: true }).fill('First version');
    await press(page, 'Save the comment');
    await expect(page.getByText('First version')).toBeVisible();
    await expect(page.getByText(', edited')).toBeVisible();
    await press(page, 'Delete your comment');
    await confirm(page, 'Delete the comment');
    await expect(page.getByText('This comment was deleted.')).toBeVisible();
    await page.reload();
    await expect(page.getByText('This comment was deleted.')).toBeVisible();
    await expect(page.getByText('First version')).toHaveCount(0);
    await page.goto(project);
  });

  await test.step('a project is completed, archived and reopened', async () => {
    await choose(page, 'Archive me', 'Complete the project');
    await expect(dialog(page).getByText('1 task of 1 is unfinished.')).toBeVisible();
    await confirm(page, 'Complete the project');
    await press(page, 'Archive');
    await confirm(page, 'Archive the project');
    await expect(page.getByText(/This project is in the archive\./)).toBeVisible();
    await page.reload();
    await press(page, 'Reopen');
    await confirm(page, 'Reopen the project');
    await expect(page.getByRole('button', { name: 'New task' }).first()).toBeVisible();
  });

  await test.step('an assessment ends, and evidence is taken away', async () => {
    await page.goto(`/o/${work}/findings/systems`);
    await press(page, 'New system');
    await dialog(page).getByLabel('Name', { exact: true }).fill('Storefront');
    await confirm(page, 'Add the system');
    await page.goto(`/o/${work}/findings/assessments`);
    await press(page, 'New assessment');
    await dialog(page).getByLabel('Name', { exact: true }).fill('Spring check');
    await dialog(page).getByLabel('End date').fill(day(20));
    await dialog(page).getByRole('textbox', { name: 'Scope' }).fill('The staging copy only.');
    await dialog(page).getByLabel('Authorized by').fill('Dana Holm');
    await dialog(page).getByRole('checkbox', { name: 'Storefront' }).check();
    await dialog(page).getByRole('button', { name: 'Save the draft' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Spring check' })).toBeVisible();
    const assessment = page.url();
    await press(page, 'Start');
    await confirm(page, 'Start the assessment');

    await press(page, 'New finding');
    await dialog(page).getByLabel('Title').fill('Old library');
    await dialog(page).getByRole('textbox', { name: 'Description' }).fill('Two years old.');
    await dialog(page).getByLabel('Severity').selectOption({ label: 'Low' });
    await dialog(page).getByLabel('Due date').fill(day(9));
    await dialog(page).getByRole('button', { name: 'Record the finding' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Old library' })).toBeVisible();
    finding = new URL(page.url()).pathname;
    await press(page, 'Add evidence');
    await dialog(page).getByLabel('What it shows').fill('Version list');
    await dialog(page).getByLabel('Note').fill('Kept in the shared folder.');
    await confirm(page, 'Add the evidence');
    await press(page, 'Remove Version list');
    await holdDown(dialog(page).getByRole('button', { name: 'Remove it' }));
    await expect(page.getByText('Kept in the shared folder.')).toHaveCount(0);

    await page.goto(assessment);
    await choose(page, 'Spring check', 'Complete the assessment');
    await confirm(page, 'Complete the assessment');
    await expect(page.getByText(/^This assessment is over/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'New finding' })).toHaveCount(0);
  });

  const found = Object.entries({
    '': 'Old library',
    '/projects': 'Archive me',
    '/tasks?owner=everyone': 'Clean the shelves',
    '/findings': 'Old library',
    [finding]: 'Two years old.',
    '/findings/map': 'Old library',
    '/findings/systems': 'Storefront',
    '/findings/assessments': 'Spring check',
    '/people': 'Member',
    '/people/teams': 'Teams',
    '/audit': 'Audit',
    '/settings': 'Settings',
  });
  await test.step('every page comes with its data, and without styles the policy refuses', async () => {
    // One after the other: the API answers only twenty requests of one person at once.
    for (const [path, text] of found) {
      const answer = await page.request.get(path.startsWith('/o/') ? path : `/o/${work}${path}`, {
        headers: { 'Sec-Fetch-Dest': 'document' },
      });
      const html = await answer.text();
      expect(html.includes(text), `${path} comes with "${text}"`).toBe(true);
      expect(html, path).not.toMatch(/<[a-z]+[^>]* style=/);
    }
  });

  await test.step('very large text fits on a phone on every page', async () => {
    for (const path of [...found.map(([path]) => path), '/notifications', '/account']) {
      await page.goto(/^\/(o\/|account)/.test(path) ? path : `/o/${work}${path}`);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.waitForLoadState('networkidle');
      expect(await cutTextOf(page, 390), path).toEqual([]);
    }
  });
  expect(problems).toEqual([]);
});
