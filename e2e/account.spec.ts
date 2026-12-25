import { expect, test } from '@playwright/test';
import { Authenticator, createPeople, enterCode, linkFor, password, signIn } from './helpers';

const tag = `account-${Date.now().toString(36)}`;
const mail = (who: string) => `${who}-${tag}@halden.example`;

/** docs/audit: MIS-01. The person keeps their account while both ways to prove it change. */
test('someone moves to a new email address and a new phone', async ({ browser }) => {
  test.setTimeout(240_000);
  const { problems, join, createOrganization } = createPeople(browser, 'Halden Move');
  await createOrganization(mail('pat'), tag, mail('mara'));
  const { page, app: oldApp } = await join(mail('mara'), 'Mara Lindqvist');
  const press = (name: string) => page.getByRole('button', { name, exact: true }).click();

  await test.step('the address changes only when the link in the new mailbox is opened', async () => {
    await page.goto('/account');
    await press('Change the email address');
    await page.getByLabel('New email address').fill(mail('mara.new'));
    await page.getByLabel('Your password').fill(password);
    await page.getByLabel('Code', { exact: true }).fill(await oldApp.code());
    await press('Send the link');
    await expect(page.getByText(`We sent a link to ${mail('mara.new')}`)).toBeVisible();
    await page.goto(await linkFor(mail('mara.new'), 'new-email'));
    await press('Use this address');
    await expect(
      page.getByRole('heading', { name: 'Your email address is changed' }),
    ).toBeVisible();
    await page.getByRole('link', { name: 'Go to your account' }).click();
    await expect(page.getByText(mail('mara.new')).first()).toBeVisible();
  });

  const newApp = await test.step('the new app replaces the old one', async () => {
    await press('Change the authenticator app');
    await page.getByLabel('Your password').fill(password);
    await page.getByLabel('Code', { exact: true }).fill(await oldApp.code());
    await press('Show the new key');
    const key = await page.locator('code').first().innerText();
    const next = new Authenticator(key.replace(/\s/g, ''));
    await page.getByLabel('6-digit code').fill(await next.code());
    await press('Use the new app');
    await page.getByRole('checkbox').check();
    await press('Done');
    await expect(page.getByRole('button', { name: 'Change the authenticator app' })).toBeVisible();
    return next;
  });

  await test.step('from now on only the new ones let them in', async () => {
    await page.context().clearCookies();
    await page.goto('/sign-in');
    await signIn(page, mail('mara'));
    await expect(page.getByText("That email and password don't match.")).toBeVisible();
    await signIn(page, mail('mara.new'));
    await enterCode(page, oldApp);
    await expect(page.getByText('That code did not work.')).toBeVisible();
    await enterCode(page, newApp);
    await expect(page).toHaveURL(new RegExp(`/o/${tag}$`));
  });
  expect(problems).toEqual([]);
});
