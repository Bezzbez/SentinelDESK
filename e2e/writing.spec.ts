import { expect, test, type Locator, type Page } from '@playwright/test';
import { createPeople, enterCode, invite, signIn, type Authenticator } from './helpers';

const tag = `writing-${Date.now().toString(36)}`;
const mail = (who: string) => `${who}-${tag}@halden.example`;
const home = `/o/${tag}`;
const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const text = 'The token stays valid after signing out.';

let mara: Page;
let jun: { page: Page; app: Authenticator };
let problems: string[];
let task: string;

const press = (page: Page | Locator, name: string) =>
  page.getByRole('button', { name, exact: true }).filter({ visible: true }).first().click();
const comment = (page: Page) => page.getByLabel('New comment');
/** By the link, as people do it. `goto` would load the whole page again. */
const toTasks = (page: Page) =>
  page.getByRole('link', { name: 'Tasks', exact: true }).filter({ visible: true }).first().click();
const toTask = async (page: Page) => {
  await page.getByRole('link', { name: 'Shorten the sessions' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Shorten the sessions' })).toBeVisible();
};

test.beforeAll(async ({ browser }) => {
  test.setTimeout(180_000);
  const people = createPeople(browser, 'Halden Writing');
  problems = people.problems;
  await people.createOrganization(mail('pat'), tag, mail('mara'));
  mara = (await people.join(mail('mara'), 'Mara Lindqvist')).page;
  await mara.goto(`${home}/people`);
  await invite(mara, mail('jun'), /member/i);
  jun = await people.join(mail('jun'), 'Jun Park');

  const dialog = mara.getByRole('dialog');
  const send = async (name: string) => {
    await press(dialog, name);
    await expect(dialog).toHaveCount(0);
  };
  await mara.goto(`${home}/projects`);
  await press(mara, 'New project');
  await dialog.getByLabel('Name', { exact: true }).fill('Customer portal');
  await dialog.getByRole('checkbox', { name: 'Jun Park' }).check();
  await send('Create the project');
  await press(mara, 'New task');
  await dialog.getByLabel('Title').fill('Shorten the sessions');
  await dialog.getByLabel('Owner').selectOption({ label: 'Mara Lindqvist' });
  await dialog.getByLabel('End date').fill(day(20));
  await send('Create the task');
  await toTask(mara);
  task = new URL(mara.url()).pathname;

  await mara.goto(`${home}/findings/systems`);
  await press(mara, 'New system');
  await dialog.getByLabel('Name', { exact: true }).fill('Billing API');
  await dialog.getByLabel('Kind').selectOption({ label: 'API' });
  await send('Add the system');
  await mara.goto(`${home}/findings/assessments`);
  await press(mara, 'New assessment');
  await dialog.getByLabel('Name', { exact: true }).fill('Winter test');
  await dialog.getByLabel('End date').fill(day(30));
  await dialog.getByRole('checkbox', { name: 'Billing API' }).check();
  await dialog.getByRole('textbox', { name: 'Scope' }).fill('The staging copy.');
  await dialog.getByLabel('Authorized by').fill('Dana Holm');
  await send('Save the draft');
  await press(mara, 'Start');
  await send('Start the assessment');
});
test.beforeEach(() => mara.setViewportSize({ width: 1366, height: 768 }));
test.afterEach(() => expect(problems).toEqual([]));

test('going on writing leads back to the same place in the text', async () => {
  await mara.goto(task);
  await press(mara, 'Edit the task');
  const field = mara.getByRole('textbox', { name: 'Description' });
  await field.fill('Sessions stay open for a week.');
  await field.press('Home');
  for (let i = 0; i < 9; i++) await field.press('ArrowRight');
  for (const goOn of [
    () => mara.getByRole('button', { name: 'Go on writing' }).click(),
    () => mara.keyboard.press('Escape'),
  ]) {
    await mara.keyboard.press('Escape');
    await expect(mara.getByRole('alertdialog')).toBeVisible();
    await expect(mara.getByRole('button', { name: 'Go on writing' })).toBeFocused();
    await goOn();
    await expect(mara.getByRole('alertdialog')).toHaveCount(0);
    await expect(field).toBeFocused();
    await mara.keyboard.type('!');
  }
  await expect(field).toHaveValue('Sessions !!stay open for a week.');
  await mara.keyboard.press('Escape');
  await press(mara, 'Close without saving');
  await expect(mara.getByRole('dialog')).toHaveCount(0);
  await expect(mara.getByRole('button', { name: 'Edit the task' })).toBeFocused();
});

/** Where the parts of the open dialog are, and what of the focused field can be seen. */
const measure = (page: Page) =>
  page.getByRole('dialog').evaluate((dialog) => {
    const seen = (element: Element) => {
      const { top, bottom } = element.getBoundingClientRect();
      return top >= 0 && bottom <= innerHeight;
    };
    const box = dialog.querySelector('.overflow-y-auto') ?? dialog;
    const place = box.getBoundingClientRect();
    const field = document.activeElement!.getBoundingClientRect();
    const scrolls =
      getComputedStyle(box).overflowY === 'auto' && box.scrollHeight > box.clientHeight;
    return {
      title: seen(dialog.querySelector('h2')!),
      send: seen(dialog.querySelector('button[type="submit"]')!),
      scrolls,
      // All of a field. Of a tall one the browser shows at least the line that is written in.
      fieldInView:
        !box.contains(document.activeElement) ||
        Math.min(field.bottom, place.bottom) - Math.max(field.top, place.top) >=
          Math.min(field.height, 44),
      inside: dialog.getBoundingClientRect().height <= innerHeight,
      sideways: dialog.scrollWidth > dialog.clientWidth || box.scrollWidth > box.clientWidth,
    };
  });

test('long dialogs keep their title and buttons in view', async ({ browserName }, info) => {
  const dialogs = [
    {
      name: 'new-finding',
      path: `${home}/findings`,
      open: 'New finding',
      send: 'Record the finding',
    },
    { name: 'edit-task', path: task, open: 'Edit the task', send: 'Save the task' },
  ];
  for (const { name, path, open, send } of dialogs) {
    for (const [width, height] of [
      [1366, 768],
      [390, 844],
      [320, 568],
    ] as const) {
      await mara.setViewportSize({ width, height });
      await mara.goto(path);
      await press(mara, open);
      await mara
        .getByRole('dialog')
        .getByRole('textbox', { name: 'Description' })
        .fill('One more line of a long story.\n'.repeat(12));
      await mara.getByRole('dialog').getByLabel('Title').fill('');
      const at = `${name} at ${width}x${height}`;
      const all = { title: true, send: true, inside: true, sideways: false, fieldInView: true };
      expect(await measure(mara), at).toMatchObject({ ...all, scrolls: true });
      await mara.screenshot({ path: info.outputPath(`${name}-${width}.png`) });

      // With messages next to the fields too, wherever the keyboard goes.
      await press(mara.getByRole('dialog'), send);
      await expect(mara.getByText('Enter a title.')).toBeVisible();
      await expect(mara.getByRole('dialog').getByLabel('Title')).toBeFocused();
      for (let i = 0; i < 9; i++) {
        expect(await measure(mara), `${at}, with errors, after ${i} tabs`).toMatchObject(all);
        await mara.keyboard.press('Tab');
      }
      await mara.screenshot({ path: info.outputPath(`${name}-${width}-errors.png`) });
    }
  }

  await test.step('with letters twice as large on a phone, everything scrolls', async () => {
    test.skip(browserName !== 'chromium', 'Only Chromium can change its font size here.');
    const cdp = await mara.context().newCDPSession(mara);
    await cdp.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } });
    for (const [width, height] of [
      [390, 844],
      [320, 568],
    ] as const) {
      await mara.setViewportSize({ width, height });
      await mara.goto(task);
      await press(mara, 'Edit the task');
      await expect(mara.getByRole('dialog').getByLabel('Title')).toBeFocused();
      const now = await measure(mara);
      expect(now).toMatchObject({ scrolls: false, inside: true, sideways: false });
      await mara.screenshot({ path: info.outputPath(`large-letters-${width}.png`) });
      await mara.getByRole('button', { name: 'Save the task' }).focus();
      expect((await measure(mara)).send).toBe(true);
    }
    await cdp.send('Page.setFontSizes', { fontSizes: { standard: 16, fixed: 13 } });
  });
});

test('the keyboard of a phone hides no button', async ({}, info) => {
  await mara.setViewportSize({ width: 390, height: 780 });
  await mara.goto(task);
  // This makes the page end above the keyboard on Android. The smaller window below stands for it.
  await expect(mara.locator('meta[name=viewport]')).toHaveAttribute(
    'content',
    /interactive-widget=resizes-content/,
  );
  const bar = mara.getByRole('navigation', { name: 'Main' });
  await expect(bar).toBeVisible();
  await press(mara, 'Edit the task');
  const dialog = mara.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Description' }).click();
  await mara.setViewportSize({ width: 390, height: 430 });
  expect(await measure(mara)).toMatchObject({ title: true, send: true, inside: true });
  await mara.screenshot({ path: info.outputPath('keyboard-dialog.png') });
  // A small phone: the whole dialog scrolls, down to its buttons.
  await mara.setViewportSize({ width: 360, height: 300 });
  await dialog.getByRole('button', { name: 'Save the task' }).scrollIntoViewIfNeeded();
  expect((await measure(mara)).send).toBe(true);
  await press(dialog, 'Cancel');

  // On the page itself, the bar at the bottom makes room for what is typed.
  await mara.setViewportSize({ width: 390, height: 780 });
  await comment(mara).click();
  await expect(bar).toBeVisible();
  await mara.setViewportSize({ width: 390, height: 430 });
  await expect(bar).toBeHidden();
  await mara.screenshot({ path: info.outputPath('keyboard-comment.png') });
  await comment(mara).blur();
  await expect(bar).toBeVisible();
});

// The last one: Mara signs out in it.
test('a comment that is not sent waits for its writer, and for nobody else', async () => {
  await test.step('it is there again after another page', async () => {
    await mara.goto(task);
    await comment(mara).click();
    await mara.keyboard.type(text);
    await toTasks(mara);
    await toTask(mara);
    await expect(comment(mara)).toHaveValue(text);
    await expect(mara.getByText('You typed this before.')).toBeVisible();
    const stored = await mara.evaluate(() =>
      JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage)]),
    );
    expect(stored).not.toContain('token');
  });

  await test.step('the browser asks before a reload, also from another page', async () => {
    await toTasks(mara);
    await expect(mara.getByRole('heading', { level: 1 })).toBeVisible();
    const question = mara.waitForEvent('dialog');
    await mara.evaluate(() => setTimeout(() => location.reload()));
    const asked = await question;
    expect(asked.type()).toBe('beforeunload');
    await asked.dismiss();
    await toTask(mara);
    await expect(comment(mara)).toHaveValue(text);
  });

  await test.step('somebody else who signs in in another tab does not find it here', async () => {
    const { page } = jun;
    await page.goto(task);
    await comment(page).click();
    await page.keyboard.type('Something of Jun');
    // The session changes without a word to this tab, which hears it when it is looked at again.
    await page.context().clearCookies();
    await page.context().addCookies(await mara.context().cookies());
    await page.waitForTimeout(10_500);
    await page.evaluate(() =>
      document.dispatchEvent(new Event('visibilitychange', { bubbles: true })),
    );
    await expect(
      page.locator('header').getByText('Mara Lindqvist').filter({ visible: true }).first(),
    ).toBeVisible();
    await expect(comment(page)).toHaveValue('');
  });

  await test.step('once it is sent, nobody is asked any more', async () => {
    await press(mara, 'Add the comment');
    await expect(mara.getByRole('listitem').filter({ hasText: text })).toBeVisible();
    await expect(comment(mara)).toHaveValue('');
    const asked: string[] = [];
    const note = (dialog: { type: () => string; accept: () => Promise<void> }) => {
      asked.push(dialog.type());
      void dialog.accept();
    };
    mara.on('dialog', note);
    await mara.reload();
    await expect(mara.getByRole('listitem').filter({ hasText: text })).toBeVisible();

    // Signing out loses a draft without a question, and it really signs out.
    await comment(mara).fill('Something private');
    await press(mara, 'Sign out');
    await expect(mara).toHaveURL(/sign-in/);
    expect(asked).toEqual([]);
    mara.off('dialog', note);
    expect((await mara.request.get('/api/v1/me')).status()).toBe(401);
  });

  await test.step('the next person in this tab does not get it', async () => {
    await signIn(mara, mail('jun'));
    await enterCode(mara, jun.app);
    await expect(mara).toHaveURL(new RegExp(`${home}$`));
    await mara.goto(task);
    await expect(comment(mara)).toHaveValue('');
  });
});
