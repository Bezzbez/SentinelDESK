import { expect, test } from '@playwright/test';
import { checkLayout, createPeople, enterCode, invite, signIn } from './helpers';

const tag = Date.now().toString(36);
const mail = (who: string) => `${who}-${tag}@halden.example`;

test('from an empty system to a working organization', async ({ browser }, info) => {
  test.setTimeout(150_000);
  const { problems, open, join, createOrganization } = createPeople(browser, 'Halden Systems');
  await checkLayout(await open('/sign-in'), 'sign-in', info);

  // The first platform admin chooses a password from the link the command prints.
  const platform = await createOrganization(mail('pat'), `halden-${tag}`, mail('mara'));
  await expect(platform.getByText('Waiting for its first admin').first()).toBeVisible();

  // The organization's admin joins and invites a member.
  const mara = await join(mail('mara'), 'Mara Lindqvist');
  await mara.page.getByRole('link', { name: 'People' }).click();
  await invite(mara.page, mail('jun'), /member/i);

  // A member sees names and roles, not emails, and has no controls.
  const jun = await join(mail('jun'), 'Jun Park');
  await jun.page.getByRole('link', { name: 'People' }).click();
  await expect(jun.page.getByText('Mara Lindqvist').first()).toBeVisible();
  await expect(jun.page.getByText(mail('mara'))).toHaveCount(0);
  await expect(jun.page.getByRole('button', { name: /^Actions for/ })).toHaveCount(0);
  await expect(jun.page.getByRole('link', { name: 'Organizations' })).toHaveCount(0);

  // The proof of the email address is used up. The session cookie is out of reach of scripts and tied to this one site.
  const cookies = await jun.page.context().cookies();
  expect(cookies).toEqual([
    expect.objectContaining({
      name: '__Host-session',
      httpOnly: true,
      secure: true,
      sameSite: 'Lax',
      path: '/',
    }),
  ]);
  expect(await jun.page.evaluate(() => document.cookie)).toBe('');

  // Joining closes the platform admin's way in, and they still cannot look inside.
  await platform.reload();
  await expect(platform.getByText('Waiting for its first admin')).toHaveCount(0);
  await platform.goto(`/o/halden-${tag}/people`);
  await expect(platform.getByText('Mara Lindqvist')).toHaveCount(0);

  // Every page fits every supported width.
  await mara.page.reload();
  await platform.goto('/platform');
  await checkLayout(platform, 'organizations', info);
  for (const [name, path] of [
    ['people', `/o/halden-${tag}/people`],
    ['settings', `/o/halden-${tag}/settings`],
    ['account', '/account'],
  ] as const) {
    await mara.page.goto(path);
    await checkLayout(mara.page, name, info);
  }
  await mara.page.goto(`/o/halden-${tag}/people`);

  // A role change signs the person out at once. The new role applies after they return.
  await mara.page.reload();
  await mara.page.getByRole('button', { name: 'Actions for Jun Park' }).first().click();
  await mara.page.getByRole('menuitem', { name: 'Change role' }).click();
  await mara.page.getByRole('radio', { name: /manager/i }).check();
  await mara.page.getByRole('button', { name: 'Change the role' }).click();
  await expect(mara.page.getByRole('dialog')).toHaveCount(0);
  await jun.page.reload();
  await expect(jun.page).toHaveURL(/sign-in/);
  await expect(jun.page.getByText('Mara Lindqvist')).toHaveCount(0);
  await signIn(jun.page, mail('jun'));
  await enterCode(jun.page, jun.app);
  await jun.page.getByRole('link', { name: 'People' }).click();
  await expect(jun.page.getByText(mail('mara')).first()).toBeVisible();

  // Signing out leaves nothing behind, neither with the back button nor with the address.
  await jun.page.goto(`/o/halden-${tag}/people`);
  await expect(jun.page.getByText(mail('mara')).first()).toBeVisible();
  await jun.page.goto('/account');
  await jun.page.getByRole('button', { name: 'Sign out', exact: true }).first().click();
  await expect(jun.page).toHaveURL(/sign-in/);
  await jun.page.goBack();
  await expect(jun.page).toHaveURL(/sign-in/);
  await expect(jun.page.getByText(mail('mara'))).toHaveCount(0);
  await jun.page.goto(`/o/halden-${tag}/people`);
  await expect(jun.page).toHaveURL(/sign-in/);

  expect(problems).toEqual([]);
});

test('made-up addresses do not get around the sign-in limit', async ({ request }) => {
  const answers: number[] = [];
  for (let i = 1; i <= 6; i++) {
    const res = await request.post('/api/v1/auth/sign-in', {
      headers: {
        Origin: process.env.E2E_WEB!,
        'X-SentinelDesk': '1',
        'X-Forwarded-For': `203.0.113.${i}`,
        Forwarded: `for=203.0.113.${i}`,
        'X-Real-IP': `203.0.113.${i}`,
      },
      data: { email: mail('target'), password: 'a wrong password here' },
    });
    answers.push(res.status());
  }
  expect(answers).toEqual([401, 401, 401, 401, 401, 429]);
});
