import { expect, test, type Page } from '@playwright/test';
import { checkLayout, createPeople, invite } from './helpers';

const tag = `lab-${Date.now().toString(36)}`;
const mail = (who: string) => `${who}-${tag}@halden.example`;
const home = `/o/${tag}`;
const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

const critical = 'Reports readable across organizations';
const high = 'Sessions survive a password change';
const fix = 'Scope the Reports API';

const dialog = (page: Page) => page.getByRole('dialog');
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const pick = async (page: Page, menu: string, item: string) => {
  await press(page, menu);
  await page.getByRole('menuitem', { name: item }).click();
};
const step = (page: Page) => page.locator('[aria-current=step]');

/** docs/milestones/4: the journey of SD-106 from the prototype, by the people it takes. */
test('a critical finding is planned, fixed, retested by someone else and reported', async ({
  browser,
}, info) => {
  test.setTimeout(240_000);
  const { problems, join, createOrganization } = createPeople(browser, 'Halden Lab');
  await createOrganization(mail('pat'), tag, mail('mara'));
  const { page: mara } = await join(mail('mara'), 'Mara Lindqvist');
  await mara.goto(`${home}/people`);
  await invite(mara, mail('tomas'), /manager/i);
  for (const who of ['jun', 'priya', 'leo']) await invite(mara, mail(who), /member/i);
  const [{ page: tomas }, { page: jun }, { page: priya }, { page: leo }] = await Promise.all([
    join(mail('tomas'), 'Tomas Adeyemi'),
    join(mail('jun'), 'Jun Park'),
    join(mail('priya'), 'Priya Nair'),
    join(mail('leo'), 'Leo Brandt'),
  ]);
  for (const page of [mara, tomas, jun, priya, leo])
    await page.setViewportSize({ width: 1366, height: 768 });

  let project = '';
  await test.step('a manager prepares the project and an authorized assessment', async () => {
    await tomas.goto(`${home}/projects`);
    await tomas.getByRole('button', { name: 'New project' }).first().click();
    await dialog(tomas).getByLabel('Name', { exact: true }).fill('Tenant isolation');
    await dialog(tomas).getByRole('checkbox', { name: 'Jun Park' }).check();
    await press(tomas, 'Create the project');
    await expect(tomas.getByRole('heading', { level: 1, name: 'Tenant isolation' })).toBeVisible();
    project = new URL(tomas.url()).pathname;
    expect(project).toMatch(new RegExp(`^${home}/projects/tenant-isolation-[a-z0-9]{4}$`));

    await tomas.goto(`${home}/findings/systems`);
    await press(tomas, 'New system');
    await dialog(tomas).getByLabel('Name', { exact: true }).fill('Reports API');
    await dialog(tomas).getByLabel('Kind').selectOption({ label: 'API' });
    await press(tomas, 'Add the system');
    await expect(dialog(tomas)).toHaveCount(0);

    await tomas.getByRole('link', { name: 'Assessments' }).click();
    await press(tomas, 'New assessment');
    await dialog(tomas).getByLabel('Name', { exact: true }).fill('Release check');
    await dialog(tomas).getByLabel('End date').fill(day(30));
    await dialog(tomas).getByRole('checkbox', { name: 'Reports API' }).check();
    await dialog(tomas).getByRole('checkbox', { name: 'Priya Nair' }).check();
    await press(tomas, 'Save the draft');
    await expect(tomas.getByRole('heading', { level: 1, name: 'Release check' })).toBeVisible();
    await expect(tomas.getByRole('button', { name: 'New finding' })).toHaveCount(0);

    // Without a scope and someone who allowed it, it cannot start.
    await press(tomas, 'Start');
    await expect(
      dialog(tomas).getByText('Still missing: the scope, who authorized it.'),
    ).toBeVisible();
    await expect(tomas.getByRole('button', { name: 'Start the assessment' })).toHaveCount(0);
    await press(tomas, 'Edit the assessment');
    await dialog(tomas)
      .getByRole('textbox', { name: 'Scope' })
      .fill('The staging copy of the Reports API.\nNo load tests.');
    await dialog(tomas).getByLabel('Authorized by').fill('Dana Holm, head of engineering');
    await press(tomas, 'Save the assessment');
    await expect(dialog(tomas)).toHaveCount(0);
    await press(tomas, 'Start');
    await press(tomas, 'Start the assessment');
    await expect(dialog(tomas)).toHaveCount(0);
    await expect(tomas.getByRole('button', { name: 'New finding' })).toBeVisible();
  });
  const assessment = new URL(tomas.url()).pathname;

  // Their numbers are random, so the addresses are read from the browser.
  const recorded: string[] = [];
  await test.step('a tester records two findings', async () => {
    for (const [title, severity] of [
      [critical, 'Critical'],
      [high, 'High'],
    ] as const) {
      await priya.goto(`${home}/findings`);
      await press(priya, 'New finding');
      await dialog(priya).getByLabel('Title').fill(title);
      await dialog(priya)
        .getByRole('textbox', { name: 'Description' })
        .fill('Changing the number in the address opens the report of another organization.');
      await dialog(priya).getByLabel('Severity').selectOption({ label: severity });
      await dialog(priya).getByLabel('Owner').selectOption({ label: 'Jun Park' });
      await dialog(priya).getByLabel('Due date').fill(day(5));
      await dialog(priya).getByLabel('ASVS reference').fill('V8 Authorization');
      await press(priya, 'Record the finding');
      await expect(priya.getByRole('heading', { level: 1, name: title })).toBeVisible();
      await expect(priya.getByText('No task yet')).toBeVisible();
      // Only a manager decides about the work.
      await expect(priya.getByRole('button', { name: 'Plan the fix' })).toHaveCount(0);
      const address = new URL(priya.url()).pathname;
      expect(address).toMatch(new RegExp(`^${home}/findings/\\d{4}$`));
      recorded.push(address);
    }
  });
  const [finding, other] = recorded as [string, string];

  await test.step('the plan ends too late, and every view says so', async () => {
    await tomas.goto(finding);
    await press(tomas, 'Plan the fix');
    await expect(dialog(tomas).getByLabel('Title')).toHaveValue(critical);
    await dialog(tomas).getByLabel('Title').fill(fix);
    await dialog(tomas).getByLabel('End date').fill(day(12));
    await expect(tomas.getByText(/^The finding is due before that/)).toBeVisible();
    await dialog(tomas).getByRole('button', { name: 'Plan the fix' }).click();
    await expect(dialog(tomas)).toHaveCount(0);
    await expect(tomas.getByText(/That is 7 days too late\./)).toBeVisible();

    await tomas.goto(home);
    const top = tomas.getByRole('list', { name: 'Needs attention today' });
    await expect(top.getByRole('listitem').first()).toContainText(critical);
    await expect(top.getByRole('list', { name: 'Where it belongs' })).toContainText(fix);
    await expect(top.getByRole('listitem').first()).toContainText('Fix 7 days too late');
    // It says so there, and not once more below.
    await expect(tomas.getByRole('heading', { name: "Dates that don't fit" })).toHaveCount(0);
    await tomas.goto(project);
    await expect(tomas.getByText('Blocked by 1 critical finding')).toBeVisible();
    await expect(tomas.getByRole('table', { name: 'Findings' })).toContainText(
      'Fix 7 days too late',
    );
    await tomas.goto(`${project}?view=timeline`);
    await expect(tomas.getByRole('region', { name: 'Timeline' })).toContainText('Finding due');
    await tomas.goto(`${home}/findings?plan=conflict`);
    await expect(tomas.getByRole('table').getByRole('link', { name: critical })).toBeVisible();
    await expect(tomas.getByRole('table').getByRole('link', { name: high })).toHaveCount(0);
    await tomas.goto(finding);
    await tomas.getByRole('link', { name: 'See it on the map' }).click();
    const box = tomas.getByRole('group', { name: 'Map' }).getByRole('button', { pressed: true });
    await expect(box).toContainText(critical);
    await expect(box.getByLabel('Due before its task ends')).toBeVisible();
    await expect(box).toBeInViewport();
  });

  await test.step('it clears when the due date moves, which takes a reason', async () => {
    await tomas.goto(finding);
    await press(tomas, 'Change the due date');
    await dialog(tomas).getByLabel('Due date').fill(day(14));
    await press(tomas, 'Save the finding');
    await expect(dialog(tomas)).toBeVisible();
    await dialog(tomas).getByLabel('Reason').fill('The release moved by a week.');
    await press(tomas, 'Save the finding');
    await expect(dialog(tomas)).toHaveCount(0);
    await expect(tomas.getByText('Reason: The release moved by a week.')).toBeVisible();
    await tomas.goto(home);
    await expect(
      tomas.getByRole('list', { name: 'Needs attention today' }).getByText(critical).first(),
    ).toBeVisible();
    await expect(tomas.getByRole('heading', { name: "Dates that don't fit" })).toHaveCount(0);
  });

  await test.step('the open critical finding blocks its project', async () => {
    await tomas.goto(project);
    await pick(tomas, 'Actions for Tenant isolation', 'Complete the project');
    await expect(dialog(tomas)).toContainText('1 critical finding is still open.');
    await expect(dialog(tomas).getByRole('link', { name: 'Show the open findings' })).toBeVisible();
    await expect(dialog(tomas).getByRole('button', { name: 'Complete the project' })).toHaveCount(
      0,
    );
    await press(tomas, 'Cancel');
    await expect(tomas.getByRole('button', { name: 'New task' })).toBeVisible();
  });

  await test.step('nobody retests a fix they were part of', async () => {
    // Sent by the manager, who is now part of it.
    await tomas.goto(finding);
    await press(tomas, 'Start the fix');
    await press(tomas, 'Send to retest');
    await expect(step(tomas)).toHaveText('Retest');
    await expect(tomas.getByText(/^You sent this fix to retest/)).toBeVisible();
    await expect(tomas.getByRole('button', { name: 'Record a retest' })).toHaveCount(0);
    await priya.goto(finding);
    await press(priya, 'Record a retest');
    await dialog(priya)
      .getByRole('radio', { name: /^Failed/ })
      .check();
    await dialog(priya)
      .getByLabel('What did you test?')
      .fill('The report of the other one still opens.');
    await press(priya, 'Record the retest');
    await expect(step(priya)).toHaveText('In progress');

    // The owner fixes it again, and finishes their part of the task.
    await jun.goto(home);
    await jun.getByRole('link', { name: critical }).first().click();
    await press(jun, 'Send to retest');
    await expect(jun.getByText(/^You owned this finding/)).toBeVisible();
    await expect(jun.getByRole('button', { name: 'Record a retest' })).toHaveCount(0);
    await jun
      .getByRole('list', { name: 'Where it belongs' })
      .getByRole('link', { name: fix })
      .click();
    await press(jun, 'Start the task');
    await press(jun, 'Send to review');
    await expect(jun.getByText(/^This task fixes 1 open finding/)).toBeVisible();
    await expect(jun.getByRole('button', { name: 'Mark as done' })).toHaveCount(0);
  });

  await test.step('closing it takes evidence and a second person, and finishes the task', async () => {
    await priya.goto(finding);
    await press(priya, 'Record a retest');
    await expect(priya.getByText(/^Recorded under your name, Priya Nair/)).toBeVisible();
    await dialog(priya)
      .getByLabel('What did you test?')
      .fill('Asked for the same report from two sides.');
    await dialog(priya)
      .getByRole('radio', { name: /^Passed/ })
      .check();
    await press(priya, 'Record the retest');
    const evidence = dialog(priya).getByLabel('Link to the evidence');
    await expect(evidence).toHaveAttribute('aria-invalid', 'true');
    await expect(evidence).toBeFocused();
    await evidence.fill('https://notes.halden.example/retest-1');
    await press(priya, 'Record the retest');
    await expect(step(priya)).toHaveText('Retest');
    await expect(priya.getByText(/^It passed its retest\. An admin or manager/)).toBeVisible();
    await expect(priya.getByRole('button', { name: 'Review the fix' })).toHaveCount(0);

    // The manager sent an earlier attempt to retest, so only the admin is left.
    await tomas.goto(finding);
    await expect(tomas.getByText(/^It passed its retest\. An admin or manager/)).toBeVisible();
    await expect(tomas.getByRole('button', { name: 'Review the fix' })).toHaveCount(0);

    await mara.goto(home);
    await expect(mara.getByText('Waits for a second person to confirm the fix')).toBeVisible();
    await mara.getByRole('link', { name: critical }).first().click();
    await press(mara, 'Review the fix');
    await expect(dialog(mara)).toContainText('What Priya Nair tested');
    await dialog(mara)
      .getByRole('radio', { name: /^Confirm/ })
      .check();
    await expect(dialog(mara).getByRole('checkbox', { name: /Also mark the task/ })).toBeChecked();
    await press(mara, 'Confirm and close');
    await expect(step(mara)).toHaveText('Closed');
    await expect(
      mara.getByText('Fixed. Priya Nair retested it. Mara Lindqvist confirmed it.'),
    ).toBeVisible();

    await mara.goto(project);
    await expect(mara.getByText('1 of 1 task done').first()).toBeVisible();
    await expect(mara.getByText(/^Blocked by/)).toHaveCount(0);
    await mara.goto(home);
    await expect(
      mara.getByRole('list', { name: 'Needs attention today' }).getByRole('listitem').first(),
    ).toContainText(high);
    await expect(
      mara.getByRole('list', { name: 'Needs attention today' }).getByText(critical),
    ).toHaveCount(0);
    await expect(mara.getByRole('region', { name: 'Recent changes' })).toContainText(critical);
  });

  await test.step('the report has the numbers of the list', async () => {
    await mara.goto(`${home}/findings`);
    await expect(mara.getByRole('button', { name: /^Critical\s*0 open of 1/ })).toBeVisible();
    await expect(mara.getByRole('button', { name: /^High\s*1 open of 1/ })).toBeVisible();
    await mara.goto(assessment);
    await mara.getByRole('link', { name: 'Report', exact: true }).click();
    const result = mara.getByRole('region', { name: 'Result' });
    await expect(result.getByRole('definition')).toHaveText(['2', '1', '1', '0']);
    await expect(result.getByRole('row', { name: 'Critical 0 1' })).toBeVisible();
    await expect(result.getByRole('row', { name: 'High 1 1' })).toBeVisible();
    await expect(mara.getByText('Retest passed')).toBeVisible();
    await expect(mara.getByText('Retest failed')).toBeVisible();
  });

  await test.step('someone outside cannot find any of it', async () => {
    await leo.goto(`${home}/findings`);
    await expect(leo.getByRole('heading', { name: 'No open findings' })).toBeVisible();
    for (const address of [finding, assessment, `${assessment}/report`]) {
      await leo.goto(address);
      await expect(leo.getByRole('heading', { name: "We couldn't find this page" })).toBeVisible();
    }
  });

  await test.step('a finding that comes back reopens its task', async () => {
    await tomas.goto(finding);
    await press(tomas, 'Reopen the finding');
    await dialog(tomas).getByLabel('Reason').fill('The new version has it again.');
    await dialog(tomas).getByRole('button', { name: 'Reopen the finding' }).click();
    await expect(step(tomas)).toHaveText('Open');
    await expect(tomas.getByText(/before it was reopened/)).toHaveCount(2);
    await tomas
      .getByRole('list', { name: 'Where it belongs' })
      .getByRole('link', { name: fix })
      .click();
    await expect(tomas.getByRole('heading', { level: 1, name: fix })).toBeVisible();
    await expect(step(tomas)).toHaveText('In progress');
  });

  for (const [name, path] of [
    ['home-lab', home],
    ['findings', `${home}/findings?status=any`],
    ['finding', finding],
    ['finding-unplanned', other],
    ['map', `${home}/findings/map?finding=${finding.split('/').at(-1)}`],
    ['systems', `${home}/findings/systems`],
    ['assessments', `${home}/findings/assessments`],
    ['assessment', assessment],
    ['report', `${assessment}/report`],
  ] as const) {
    await mara.goto(path);
    await checkLayout(mara, name, info);
  }
  // On paper: no menus, dark words on white.
  await mara.emulateMedia({ media: 'print' });
  await expect(
    mara.getByRole('navigation', { name: 'Main' }).filter({ visible: true }),
  ).toHaveCount(0);
  await expect(mara.getByRole('button', { name: /^Print/ })).toBeHidden();
  await mara.setViewportSize({ width: 794, height: 1123 });
  await mara.screenshot({ path: info.outputPath('report-print.png'), fullPage: true });

  expect(problems).toEqual([]);
});
