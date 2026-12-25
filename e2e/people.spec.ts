import { expect, test } from '@playwright/test';
import { checkLayout, createPeople, invite, linkFor, password, setUp, signIn } from './helpers';

const tag = Date.now().toString(36);
const mail = (who: string) => `${who}-people-${tag}@halden.example`;
const home = `/o/people-${tag}`;

test('joining, proving an email address, leaving and coming back', async ({ browser }, info) => {
  test.setTimeout(120_000);
  const { problems, open, join, createOrganization } = createPeople(browser, 'Halden People');
  await createOrganization(mail('pat'), `people-${tag}`, mail('mara'));

  // Before the first admin joins there is nobody to name.
  const first = await open(await linkFor(mail('mara')));
  await expect(
    first.getByRole('heading', { name: 'This organization has no admin yet' }),
  ).toBeVisible();
  await first.context().close();
  const { page: mara } = await join(mail('mara'), 'Mara Lindqvist');
  await mara.goto(`${home}/people`);
  await invite(mara, mail('leo'), /member/i);

  // Leo sees who runs it, and makes an account.
  const joining = await open(await linkFor(mail('leo')));
  const admins = joining.getByRole('region', { name: 'Who runs this organization' });
  await expect(admins.getByText('Mara Lindqvist')).toBeVisible();
  await expect(admins.getByText(mail('mara'))).toBeVisible();
  await checkLayout(joining, 'invitation', info);
  await joining.getByLabel('Your name').fill('Leo Brandt');
  await joining.getByLabel('Choose a password').fill(password);
  await joining.getByRole('button', { name: 'Create your account' }).click();
  await expect(joining).toHaveURL(/sign-in/);
  await joining.context().close();

  // In another browser the password is not enough to add an authenticator app.
  const leo = await open('/sign-in');
  await signIn(leo, mail('leo'));
  await expect(leo.getByRole('heading', { name: 'Confirm your email first' })).toBeVisible();
  await checkLayout(leo, 'confirm-first', info);
  await leo.getByRole('button', { name: 'Send the link' }).click();
  await expect(leo.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  await leo.goto(await linkFor(mail('leo'), 'confirm'));
  await expect(leo.getByRole('heading', { name: 'Confirm your email' })).toBeVisible();
  expect(leo.url(), 'the token leaves the address bar').not.toContain('#');
  await checkLayout(leo, 'confirm', info);
  await leo.getByRole('button', { name: 'It was me, go on' }).click();
  await setUp(leo);
  await expect(leo).toHaveURL(new RegExp(`${home}$`));

  // The only admin cannot leave. Leo can.
  await mara.goto(`${home}/settings`);
  await expect(mara.getByRole('link', { name: 'Make someone else an admin' })).toBeVisible();
  await leo.goto(`${home}/settings`);
  await leo.getByRole('button', { name: 'Leave the organization' }).click();
  await expect(leo.getByRole('dialog', { name: 'Leave Halden People?' })).toBeVisible();
  await leo.getByRole('button', { name: 'Leave', exact: true }).click();
  await expect(leo.getByRole('dialog')).toHaveCount(0);
  await leo.goto(home);
  await expect(leo.getByRole('heading', { name: "We couldn't find this page" })).toBeVisible();

  // Leo is gone from the list, and an invitation brings them back.
  await mara.goto(`${home}/people`);
  await expect(mara.getByRole('button', { name: 'Actions for Leo Brandt' })).toHaveCount(0);
  await invite(mara, mail('leo'), /member/i);
  await leo.goto(await linkFor(mail('leo'), 'invitation'));
  await leo.getByRole('button', { name: 'Join Halden People' }).click();
  await expect(leo).toHaveURL(new RegExp(`${home}$`));

  // The API does the searching.
  await mara.reload();
  await mara.getByLabel('Search people').fill('leo');
  await expect(mara.getByText('1 person', { exact: true })).toBeVisible();
  expect(problems).toEqual([]);
});
