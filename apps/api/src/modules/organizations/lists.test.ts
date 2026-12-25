import type { Role } from '@sentineldesk/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, type Org } from '../../../test/harness';
import { newToken } from '../../core/crypto';
import { toCursor } from '../../core/paging';
import { createTeam, type Person, setMember } from './testing';

const h = createHarness();
let org: Org;
let admin: Person;
let member: Person;
let base: string;
const people = new Map<string, Person>();

const named = async (name: string, role: Role = 'member') => {
  const made = await h.createPerson(org, role);
  await h.db.accounts.user.update({ where: { id: made.user.id }, data: { name } });
  people.set(name, made);
  return made;
};
const names = ['Åsa Berg', 'Bo 100%', 'bo Dahl', 'Cleo Ek', 'Cleo Ek', 'Émile Roy'];

beforeAll(async () => {
  org = await h.createOrg();
  base = `/orgs/${org.slug}`;
  for (const name of names) await named(name);
  admin = await named('Zoe Admin', 'admin');
  member = await named('Zoe Member');
});
afterAll(() => h.close());

type Page = { members: { id: string; name: string; status?: string }[]; next: string | null };
const list = async (by: Person, query = '') => {
  const res = await by.client.call('get', `${base}/members?${query}`);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body as Page;
};
const search = async (by: Person, text: string, more = '') =>
  (await list(by, `search=${encodeURIComponent(text)}${more}`)).members.map(({ name }) => name);
/** Every page, two people at a time. `between` happens after each page. */
const walk = async (by: Person, between: (page: Page) => Promise<unknown> = async () => {}) => {
  const found: string[] = [];
  let cursor = '';
  for (let i = 0; i < 20; i++) {
    const page = await list(by, `limit=2${cursor && `&cursor=${cursor}`}`);
    found.push(...page.members.map(({ id }) => id));
    if (!page.next) return found;
    cursor = page.next;
    await between(page);
  }
  throw new Error('The pages never end.');
};

describe('members in pages', () => {
  it('gives everyone once, in the order people read names', async () => {
    const all = (await list(admin)).members;
    expect(all.map(({ name }) => name)).toEqual([
      'Åsa Berg',
      'Bo 100%',
      'bo Dahl',
      'Cleo Ek',
      'Cleo Ek',
      'Émile Roy',
      'Zoe Admin',
      'Zoe Member',
    ]);
    for (const by of [admin, member]) expect(await walk(by)).toEqual(all.map(({ id }) => id));
  });

  it('goes on after the last person of a page was suspended, renamed or left', async () => {
    const all = (await list(admin)).members.map(({ id }) => id);
    let step = 0;
    const seen = await walk(member, async ({ members }) => {
      const last = members.at(-1)!;
      const membershipId = last.id;
      await h.db.forOrganization(org.id, async (t) => {
        const { userId } = await t.membership.findUniqueOrThrow({ where: { id: membershipId } });
        if (step === 0)
          await setMember(h, org, { membershipId } as Person, { status: 'suspended' });
        if (step === 1)
          await t.membership.update({
            where: { id: membershipId },
            data: { status: 'suspended', leftAt: new Date() },
          });
        if (step === 2)
          await h.db.accounts.user.update({ where: { id: userId }, data: { name: 'Aa' } });
        step++;
      });
    });
    expect(step).toBeGreaterThan(2);
    expect(seen).toEqual(all);
    // As before, for the other tests.
    await h.db.forOrganization(org.id, (t) =>
      t.membership.updateMany({ data: { status: 'active', leftAt: null } }),
    );
    for (const [name, { user }] of people)
      await h.db.accounts.user.update({ where: { id: user.id }, data: { name } });
  });

  it('refuses a made-up page link with one answer', async () => {
    const made = ['x', toCursor(['a']), toCursor(['a', 'b']), toCursor(['a', 'b', 'c'])];
    for (const cursor of made) {
      const res = await member.client.call('get', `${base}/members?cursor=${cursor}`);
      expect([res.status, res.body.error.code]).toEqual([400, 'INVALID']);
    }
    // The id of someone elsewhere is only a place in the alphabet.
    const other = await createTeam(h);
    const at = toCursor(['Zoe B', other.member.membershipId]);
    const { members } = await list(member, `cursor=${at}`);
    expect(members.map(({ name }) => name)).toEqual(['Zoe Member']);
  });

  it('carries the longest name', async () => {
    const longest = '北'.repeat(120);
    const [first, second] = [await named(longest), await named(longest)];
    try {
      const { next } = await list(admin, `search=${encodeURIComponent(longest)}&limit=1`);
      const page = await list(
        admin,
        `search=${encodeURIComponent(longest)}&limit=1&cursor=${next}`,
      );
      expect([page.members.length, page.next]).toEqual([1, null]);
    } finally {
      for (const { membershipId } of [first, second])
        await h.db.forOrganization(org.id, (t) =>
          t.membership.update({
            where: { id: membershipId },
            data: { status: 'suspended', leftAt: new Date() },
          }),
        );
    }
  });
});

describe('searching members', () => {
  it('needs every word, in any case, and takes wildcards as they are', async () => {
    expect(await search(member, 'BO')).toEqual(['Bo 100%', 'bo Dahl']);
    expect(await search(member, ' ek  cle ')).toEqual(['Cleo Ek', 'Cleo Ek']);
    expect(await search(member, '%')).toEqual(['Bo 100%']);
    expect(await search(member, '_')).toEqual([]);
    expect(await search(member, 'nobody')).toEqual([]);
  });

  it('finds an email only for those who see emails', async () => {
    const { user } = people.get('Émile Roy')!;
    expect(await search(admin, user.email)).toEqual(['Émile Roy']);
    expect(await search(admin, `roy ${user.email}`)).toEqual(['Émile Roy']);
    expect(await search(member, user.email)).toEqual([]);
  });

  it('narrows by role and status, and tells members nothing about suspended people', async () => {
    expect((await list(member, 'role=admin')).members.map(({ name }) => name)).toEqual([
      'Zoe Admin',
    ]);
    const gone = people.get('bo Dahl')!;
    await setMember(h, org, gone, { status: 'suspended' });
    try {
      expect(await search(admin, 'bo', '&status=suspended')).toEqual(['bo Dahl']);
      expect(await search(admin, 'bo', '&status=active')).toEqual(['Bo 100%']);
      expect((await list(member, 'status=suspended')).members).toEqual([]);
      expect(await search(member, 'bo')).toEqual(['Bo 100%']);
    } finally {
      await setMember(h, org, gone, { status: 'active' });
    }
  });

  it.each(['role=owner', 'status=left', 'limit=101', `search=${'x'.repeat(121)}`, 'extra=1'])(
    'refuses ?%s',
    async (query) => {
      expect((await admin.client.call('get', `${base}/members?${query}`)).status).toBe(400);
    },
  );
});

describe('invitations in pages', () => {
  it('gives the newest first, goes on after one was revoked, and searches the email', async () => {
    const createdAt = new Date();
    const emails = ['ana@a.example', 'ben@b.example', 'cem@b.example', 'dan@d.example'];
    await h.db.forOrganization(org.id, (t) =>
      t.invitation.createMany({
        data: emails.map((email, i) => ({
          organizationId: org.id,
          email,
          role: 'member' as const,
          tokenHash: Buffer.from(newToken()),
          expiresAt: new Date(Date.now() + 1e6),
          // Two share a moment.
          createdAt: new Date(createdAt.getTime() + Math.floor(i / 2) * 1000),
        })),
      }),
    );
    const open = async (query: string) =>
      (await admin.client.call('get', `${base}/invitations?${query}`)).body as {
        invitations: { id: string; email: string }[];
        next: string | null;
      };
    const all = (await open('')).invitations.map(({ email }) => email);
    expect([...all].sort()).toEqual(emails);
    expect(all.slice(0, 2).sort()).toEqual(emails.slice(2));

    const first = await open('limit=1');
    await admin.client.call('post', `${base}/invitations/${first.invitations[0]!.id}/revoke`);
    const rest = await open(`limit=3&cursor=${first.next}`);
    expect([...first.invitations, ...rest.invitations].map(({ email }) => email)).toEqual(all);
    expect(rest.next).toBeNull();
    const found = (await open('search=B.EXAMPLE')).invitations.map(({ email }) => email);
    expect(found).toEqual(all.slice(1).filter((email) => email.endsWith('b.example')));
  });
});
