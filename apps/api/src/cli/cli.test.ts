import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { createHarness } from '../../test/harness';
import { hashToken } from '../core/crypto';
import { accountKit } from '../modules/auth/fixtures';
import { verifyPassword } from '../modules/auth/passwords';
import { requireTestDatabase } from '../modules/organizations/testing';
import { sampleOrganizations } from './sample-data';
import { haldenAssessments } from './sample-findings';

// The commands below write to whatever database the settings name.
requireTestDatabase(process.env);
const h = createHarness();
const kit = accountKit(h);
afterAll(() => h.close());

/** Runs the real command against this run's test database. */
const run = (file: string, args: string[] = [], env: NodeJS.ProcessEnv = {}) =>
  new Promise<{ code: number; output: string }>((resolve) => {
    execFile(
      process.execPath,
      ['--import', 'tsx', fileURLToPath(new URL(file, import.meta.url)), ...args],
      { env: { ...process.env, NODE_ENV: 'test', WEB_ORIGIN: 'http://localhost:3000', ...env } },
      (error, stdout, stderr) =>
        resolve({ code: error ? Number(error.code) : 0, output: stdout + stderr }),
    );
  });

describe('account:remove-app', () => {
  it('lets someone start again with their password and email, and never without', async () => {
    const who = await kit.personWithApp();
    const smtp = { SMTP_URL: 'smtp://127.0.0.1:1' };
    const { code, output } = await run('./remove-app.ts', [who.user.email], smtp);
    expect(code).toBe(0);
    expect(output).toContain('could not be sent');
    expect((await who.client.call('get', '/me')).status).toBe(401);
    const client = await kit.passwordStep(who);
    expect((await client.call('get', '/me')).body.stage).toBe('setup');
    expect((await client.call('post', '/auth/setup')).body.error.code).toBe('CONFIRM_EMAIL_FIRST');
    expect(await kit.events(who.user.id)).toContain('factor_removed');

    const again = await run('./remove-app.ts', [who.user.email], smtp);
    expect([again.code, again.output]).toEqual([1, expect.stringContaining('Nothing changed')]);
    expect((await run('./remove-app.ts', ['nobody@halden.example'])).code).toBe(1);
  });
});

describe('admin:create', () => {
  const email = `${crypto.randomUUID()}@halden.example`;
  const create = (address = email) => run('./create-admin.ts', ['Pia Lund', address]);
  const tokenIn = (output: string) => output.match(/\/reset#([\w-]{43})/)?.[1] ?? '';
  const link = (token: string) =>
    h.db.accounts.oneTimeToken.findUnique({ where: { tokenHash: hashToken(token) } });

  it('creates a platform admin without a password, then only renews the link', async () => {
    const first = await create();
    expect(first).toMatchObject({ code: 0, output: expect.stringContaining('created') });
    const user = await h.db.accounts.user.findUniqueOrThrow({ where: { email } });
    expect(user).toMatchObject({ name: 'Pia Lund', isPlatformAdmin: true, passwordHash: null });
    const issued = await link(tokenIn(first.output));
    expect(issued!.usedAt).toBeNull();
    const lifetime = issued!.expiresAt.getTime() - issued!.createdAt.getTime();
    expect(Math.abs(lifetime - 600_000)).toBeLessThan(5_000);

    const second = await create();
    expect(second).toMatchObject({ code: 0, output: expect.stringContaining('already exists') });
    expect((await link(tokenIn(first.output)))!.usedAt).not.toBeNull();
    expect((await link(tokenIn(second.output)))!.usedAt).toBeNull();
    expect(await h.db.accounts.user.count({ where: { email } })).toBe(1);
  });

  it('refuses an ordinary account', async () => {
    const { user } = await h.createPerson();
    const { code, output } = await create(user.email);
    expect([code, tokenIn(output)]).toEqual([1, '']);
    expect(output).toContain('ordinary account');
    const after = await h.db.accounts.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(after.isPlatformAdmin).toBe(false);
  });

  it('refuses a bad email and missing words', async () => {
    expect((await create('nope')).output).toContain('valid email');
    expect((await run('./create-admin.ts', ['Pia'])).code).toBe(1);
  });
});

describe('seed', () => {
  const find = (slug: string) =>
    h.db.forPlatform((t) => t.organization.findUnique({ where: { slug } }));
  const membersOf = async (slug: string) => {
    const { id } = (await find(slug))!;
    return h.db.forOrganization(id, (t) =>
      t.membership.findMany({ include: { user: true }, orderBy: { createdAt: 'asc' } }),
    );
  };

  it('refuses in production', async () => {
    const { code, output } = await run('./seed.ts', [], { NODE_ENV: 'production' });
    expect([code, output]).toEqual([1, expect.stringContaining('production')]);
    expect(await find('halden-systems')).toBeNull();
  });

  it('adds the sample organizations once, with random passwords that work', async () => {
    const first = await run('./seed.ts');
    expect(first.code).toBe(0);
    for (const { slug, name, people } of sampleOrganizations) {
      expect(name).toContain('(sample)');
      const organization = await find(slug);
      expect(organization?.name).toBe(name);
      expect(organization?.activatedAt).toBeInstanceOf(Date);
      const got = (await membersOf(slug)).map((m) => [m.user.email, m.role, m.status]);
      const want = people.map((p) => [p.email, p.role, p.suspended ? 'suspended' : 'active']);
      expect(got.sort()).toEqual(want.sort());
    }

    const logins = [...first.output.matchAll(/^ {2}(\S+@\S+) {2}(\S+)$/gm)];
    expect(logins).toHaveLength(9);
    expect(new Set(logins.map(([, , password]) => password)).size).toBe(9);
    for (const [, email, password] of logins) {
      const user = await h.db.accounts.user.findUniqueOrThrow({ where: { email } });
      expect(await verifyPassword(user.passwordHash, password!)).toBe(true);
    }

    // Other test files add their own rows at the same time, so look only at the sample ones.
    const everything = async () => ({
      organizations: await Promise.all(sampleOrganizations.map(({ slug }) => find(slug))),
      members: await Promise.all(sampleOrganizations.map(({ slug }) => membersOf(slug))),
    });
    const before = await everything();
    const second = await run('./seed.ts');
    expect(second.code).toBe(0);
    expect(second.output.match(/Nothing changed/g)).toHaveLength(2);
    expect(second.output).not.toMatch(/@/);
    expect(await everything()).toEqual(before);
  });

  it('adds the sample work once', async () => {
    const { id } = (await find('halden-systems'))!;
    const counts = () =>
      h.db.forOrganization(id, async (t) => [
        await t.team.count(),
        await t.project.count(),
        await t.task.count(),
        await t.task.count({ where: { status: { not: 'done' }, endsOn: { lt: new Date() } } }),
      ]);
    // The late ones: "Scope the Reports API" and "File type checks", as in the prototype.
    expect(await counts()).toEqual([3, 6, 24, 2]);
    await h.db.forOrganization(id, (t) => t.team.deleteMany());
    // With projects still there, nothing is added a second time.
    expect((await run('./seed.ts')).output).not.toContain('Added');
    expect(await counts()).toEqual([0, 6, 24, 2]);
  });

  it('adds the findings of the prototype, with its three date conflicts', async () => {
    const { id } = (await find('halden-systems'))!;
    const found = await h.db.forOrganization(id, (t) =>
      t.finding.findMany({
        include: { task: true, retests: true, involvements: true },
      }),
    );
    for (const { number } of found) expect(String(number)).toMatch(/^\d{4}$/);
    // The prototype counts them from 101, in the order of the sample.
    const titles = haldenAssessments.flatMap(({ systems }) =>
      systems.flatMap(({ findings }) => findings.map(({ title }) => title)),
    );
    const rows = titles.map((title) => found.find((row) => row.title === title)!);
    expect([rows.length, new Set(found.map(({ number }) => number)).size]).toEqual([14, 14]);
    const shown = (which: (row: (typeof rows)[number]) => boolean) =>
      rows.flatMap((row, index) => (which(row) ? 101 + index : []));
    expect(shown((row) => !row.task)).toEqual([103, 108, 114]);
    expect(shown((row) => row.status === 'closed')).toEqual([102, 109, 113]);
    expect(shown((row) => row.severity === 'critical')).toEqual([106]);
    expect(
      shown((row) => row.status !== 'closed' && !!row.task && row.task.endsOn > row.dueOn),
    ).toEqual([107, 110, 112]);
    for (const { retests, involvements } of rows)
      for (const { testerId } of retests)
        expect(involvements.map(({ membershipId }) => membershipId)).not.toContain(testerId);
  });
});
