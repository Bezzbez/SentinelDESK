import { gzipSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';
import { createPeople, invite } from './helpers';

const tag = `speed-${Date.now().toString(36)}`;
const mail = (who: string) => `${who}-${tag}@halden.example`;
const home = `/o/${tag}`;
const scripts = '**/_next/static/**/*.js';

/** Loads a page whose own code never arrives, so only what the server sent is there. */
async function withoutCode(page: Page, path: string, look: () => Promise<void>) {
  await page.route(scripts, () => {});
  await page.goto(path, { waitUntil: 'commit' });
  await look();
  await page.unroute(scripts);
}

/** What the scripts of a page weigh on their way, from the page itself. */
async function scriptsOf(page: Page, path: string) {
  const answer = await page.request.get(path, { headers: { 'Sec-Fetch-Dest': 'document' } });
  const files = new Set((await answer.text()).match(/\/_next\/static\/chunks\/[\w.~-]+\.js/g));
  const sizes = await Promise.all(
    [...files].map(async (file) => gzipSync(await (await page.request.get(file)).body()).length),
  );
  return Math.round(sizes.reduce((sum, size) => sum + size, 0) / 1024);
}

test('the first page brings its data, only for the person who asked', async ({ browser }, info) => {
  test.setTimeout(120_000);
  const { problems, join, createOrganization } = createPeople(browser, 'Halden Speed');
  await createOrganization(mail('pat'), tag, mail('mara'));
  const { page: mara } = await join(mail('mara'), 'Mara Lindqvist');
  await mara.goto(`${home}/people`);
  await invite(mara, mail('jun'), /member/i);
  const { page: jun } = await join(mail('jun'), 'Jun Park');

  // Both at the same moment, again and again.
  const people = [
    { page: mara, own: mail('mara'), other: mail('jun'), name: 'Mara Lindqvist' },
    { page: jun, own: mail('jun'), other: mail('mara'), name: 'Jun Park' },
  ];
  for (let round = 0; round < 5; round++)
    await Promise.all(
      people.map(async ({ page, own, other, name }) => {
        // Not the home page: an admin rightly reads there whom they invited.
        const answer = await page.request.get(`${home}/projects`, {
          headers: { 'Sec-Fetch-Dest': 'document' },
        });
        const text = await answer.text();
        expect(text).toContain(own);
        expect(text).toContain(name);
        expect(text).not.toContain(other);
        // The policy refuses style attributes, so a page must not come with any.
        expect(text).not.toMatch(/<[a-z]+[^>]* style=/);
        expect(answer.headers()['cache-control']).toContain('no-store');
      }),
    );

  // A page that grows should be somebody's decision. In KB, with some room above what it is now.
  const weights = {
    'sign-in': await scriptsOf(await mara.context().browser()!.newPage(), '/sign-in'),
    home: await scriptsOf(mara, home),
    findings: await scriptsOf(mara, `${home}/findings`),
  };
  info.annotations.push({ type: 'scripts in KB', description: JSON.stringify(weights) });
  for (const [name, weight] of Object.entries(weights)) {
    expect(weight, name).toBeGreaterThan(100);
    expect(weight, name).toBeLessThan(330);
  }

  // Nobody has to wait for our code to read the page.
  await withoutCode(jun, home, async () => {
    await expect(jun.getByText('Nothing needs attention')).toBeVisible();
    await expect(jun.getByRole('link', { name: /^Jun Park/ })).toBeVisible();
  });

  // What is pressed before the code arrives counts afterwards.
  let arrive = () => {};
  const arrived = new Promise<void>((done) => (arrive = done));
  await mara.route(scripts, async (route) => {
    await arrived;
    await route.continue();
  });
  await mara.goto(`${home}/projects`, { waitUntil: 'commit' });
  await mara.getByRole('button', { name: 'New project' }).first().click();
  await expect(mara.getByRole('dialog')).toHaveCount(0);
  arrive();
  await expect(mara.getByRole('dialog')).toBeVisible();
  await mara.unroute(scripts);

  // An organization that is not theirs looks the same as one that does not exist.
  await jun.goto('/o/somebody-else');
  await expect(jun.getByRole('heading', { level: 1 })).toContainText(/find/i);

  // An ended session brings nothing, and the page is kept for after signing in.
  await jun.goto(`${home}/projects`);
  const session = (await jun.context().cookies()).find(({ name }) => name === '__Host-session')!;
  await jun.getByRole('button', { name: 'Sign out' }).filter({ visible: true }).click();
  await expect(jun).toHaveURL(/from=signed-out/);
  await jun.context().addCookies([session]);
  await jun.goto(`${home}/tasks`);
  await expect(jun).toHaveURL(/sign-in\?from=needed/);
  expect(await jun.evaluate(() => sessionStorage.getItem('sentineldesk.place'))).toContain(
    `${home}/tasks`,
  );

  expect(problems).toEqual([]);
});
