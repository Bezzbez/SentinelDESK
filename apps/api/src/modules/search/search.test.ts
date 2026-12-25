import { type Found, mostSearchText, search, searchPause } from '@sentineldesk/contracts';
import pg from 'pg';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHarness } from '../../../test/harness';
import { createLab, type Lab } from '../findings/testing';
import { type Person, setMember } from '../organizations/testing';

const h = createHarness();
let lab: Lab;
beforeEach(async () => {
  lab = await createLab(h);
});
afterAll(() => h.close());

const ask = (by: Person, text: string) =>
  by.client.call('get', `${lab.base}/search?${new URLSearchParams({ text })}`);
const look = async (by: Person, text: string): Promise<Found> => {
  const res = await ask(by, text);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return search.everything.response.parse(res.body);
};
/** What was found, in words, kind after kind. */
const names = (found: Found) => [
  ...found.findings.items.map(({ title }) => title),
  ...found.tasks.items.map(({ title }) => title),
  ...[found.projects, found.assessments, found.systems, found.people].flatMap(({ items }) =>
    items.map(({ name }) => name),
  ),
];
const nothing: Found = {
  findings: { items: [], more: false },
  tasks: { items: [], more: false },
  projects: { items: [], more: false },
  assessments: { items: [], more: false },
  systems: { items: [], more: false },
  people: { items: [], more: false },
};
const rename = (person: Person, name: string) =>
  h.db.accounts.user.update({ where: { id: person.user.id }, data: { name } });

/** One of everything, each with the word "Lantern". */
async function lightUp() {
  await lab.inOrg(async (t) => {
    await t.project.update({ where: { id: lab.project.id }, data: { name: 'Lantern project' } });
    await t.task.update({ where: { id: lab.task.id }, data: { title: 'Lantern task' } });
    await t.assessment.update({
      where: { id: lab.assessment.id },
      data: { name: 'Lantern assessment' },
    });
    await t.system.update({ where: { id: lab.system.id }, data: { name: 'Lantern system' } });
  });
  await rename(lab.colleague, 'Lantern Person');
  return lab.createFinding({ title: 'Lantern finding' });
}

describe('who finds what', () => {
  it('is what each person can open, and nothing else', async () => {
    await lightUp();
    const [finding, task, project, assessment, system, person] = [
      'Lantern finding',
      'Lantern task',
      'Lantern project',
      'Lantern assessment',
      'Lantern system',
      'Lantern Person',
    ];
    const expected: [keyof Lab, (string | undefined)[]][] = [
      ['admin', [finding, task, project, assessment, system, person]],
      ['manager', [finding, task, project, system, person]],
      ['auditor', [finding, assessment, system, person]],
      ['otherManager', [system, person]],
      ['tester', [finding, assessment, person]],
      ['owner', [finding, person]],
      ['member', [finding, task, project, person]],
      ['colleague', [finding, task, project, person]],
      ['outsider', [person]],
    ];
    for (const [who, wanted] of expected)
      expect(names(await look(lab[who] as Person, 'lantern')), who).toEqual(wanted);
  });

  it('gives a hidden number the answer of one that does not exist', async () => {
    const finding = await lightUp();
    const missing = finding.number === 9_999 ? 9_998 : 9_999;
    for (const who of [lab.otherManager, lab.outsider])
      for (const text of [`SD-${finding.number}`, String(finding.number), 'Lantern finding']) {
        const hidden = await ask(who, text);
        const unknown = await ask(who, text.replace(String(finding.number), String(missing)));
        expect(hidden.body).toEqual(nothing);
        expect(hidden.body).toEqual(unknown.body);
        expect(hidden.headers['content-length']).toBe(unknown.headers['content-length']);
      }
    // Closed or not, the people of its project find it, until they leave.
    await lab.close(finding);
    expect(names(await look(lab.colleague, `SD-${finding.number}`))).toEqual(['Lantern finding']);
    await lab.leave(lab.colleague);
    expect(await look(lab.colleague, `SD-${finding.number}`)).toEqual(nothing);
    expect(names(await look(lab.colleague, 'lantern'))).toEqual(['Lantern Person']);
  });

  it('does not let hidden ones take a place or count as "more"', async () => {
    const elsewhere = await lab.createAssessment([], 'active', 'Hidden');
    const only = { task: null, assessmentId: elsewhere.id, owner: lab.admin, title: 'Lantern' };
    for (let i = 0; i < 6; i++) await lab.createFinding({ ...only, severity: 'critical' });
    const hidden = await h.createProject(lab.org, lab.otherManager);
    for (let i = 0; i < 6; i++)
      await h.createTask(lab.org, hidden, lab.otherManager, { title: 'Lantern', endsIn: -3 });
    await lab.createFinding({ title: 'Lantern of my own', severity: 'low' });
    const found = await look(lab.member, 'lantern');
    expect(names(found)).toEqual(['Lantern of my own']);
    expect([found.findings.more, found.tasks.more]).toEqual([false, false]);
    expect((await look(lab.admin, 'lantern')).findings.more).toBe(true);
  });

  it('tells only admins and managers who is suspended, and nobody who has left', async () => {
    await rename(lab.owner, 'Lantern Suspended');
    await rename(lab.tester, 'Lantern Gone');
    await setMember(h, lab.org, lab.owner, { status: 'suspended' });
    await lab.inOrg((t) =>
      t.membership.update({
        where: { id: lab.tester.membershipId },
        data: { status: 'suspended', leftAt: new Date() },
      }),
    );
    for (const who of [lab.admin, lab.otherManager])
      expect((await look(who, 'lantern')).people.items).toEqual([
        {
          id: lab.owner.membershipId,
          name: 'Lantern Suspended',
          role: 'member',
          status: 'suspended',
        },
      ]);
    expect(await look(lab.member, 'lantern')).toEqual(nothing);
    const [me] = (await look(lab.member, lab.member.user.name)).people.items;
    expect(me).toEqual({ id: lab.member.membershipId, name: lab.member.user.name, role: 'member' });
    // An address is not a name, also for those who see it on the People page.
    expect((await look(lab.admin, lab.member.user.email)).people.items).toEqual([]);
  });

  it('is 401 without a session, and 404 for outsiders and suspended people', async () => {
    await lightUp();
    const url = `${lab.base}/search?text=lantern`;
    expect((await h.newClient().call('get', url)).status).toBe(401);
    const other = await createLab(h);
    const platform = await h.createPerson(undefined, 'member', { isPlatformAdmin: true });
    await setMember(h, lab.org, lab.member, { status: 'suspended' });
    for (const who of [other.admin, platform, lab.member])
      expect((await who.client.call('get', url)).status).toBe(404);
    // And in their own organization they find nothing of this one.
    const theirs = await other.admin.client.call('get', `${other.base}/search?text=lantern`);
    expect(theirs.body).toEqual(nothing);
  });
});

describe('what is found', () => {
  it('starts with the finding whose number was typed, in every spelling', async () => {
    const finding = await lab.createFinding({ title: 'The one', severity: 'low' });
    const { number } = finding;
    await lab.createFinding({ title: `Copied from ${number}`, severity: 'critical' });
    for (const text of [`SD-${number}`, `sd${number}`, `sd ${number}`, `${number}`, ` ${number} `])
      expect((await look(lab.manager, text)).findings.items[0]).toEqual({
        number,
        title: 'The one',
        severity: 'low',
        status: 'open',
        awaitsConfirmation: false,
      });
    expect(names(await look(lab.manager, String(number)))).toEqual([
      'The one',
      `Copied from ${number}`,
    ]);
    expect(await look(lab.manager, '999999999')).toEqual(nothing);
    expect(await look(lab.manager, '99999999999999999999')).toEqual(nothing);
  });

  it('needs every word, in any order and any capitals, and takes signs as they are', async () => {
    await lab.createFinding({ title: 'Reset link works 100% of the time' });
    await lab.createFinding({ title: 'Link in the footer' });
    const titles = async (text: string) => names(await look(lab.manager, text));
    expect(await titles('LINK reset')).toEqual(['Reset link works 100% of the time']);
    expect(await titles('link nowhere')).toEqual([]);
    expect(await titles('100%')).toEqual(['Reset link works 100% of the time']);
    for (const sign of ['%', '_', '\\', "'", '100_'])
      expect(await titles(sign), sign).toEqual(sign === '%' ? await titles('100%') : []);
  });

  it('shows five of a kind, open ones first, and says that there are more', async () => {
    await lab.close(await lab.createFinding({ title: 'Lamp 0', severity: 'high' }));
    for (const [i, severity] of (['low', 'medium', 'high', 'low'] as const).entries())
      await lab.createFinding({ title: `Lamp ${i + 1}`, severity });
    const five = (await look(lab.manager, 'lamp')).findings;
    expect(five.more).toBe(false);
    expect(five.items.map(({ title }) => title).slice(0, 2)).toEqual(['Lamp 3', 'Lamp 2']);
    expect(five.items.at(-1)).toMatchObject({ title: 'Lamp 0', status: 'closed' });
    await lab.createFinding({ title: 'Lamp 5', severity: 'critical' });
    const { items, more } = (await look(lab.manager, 'lamp')).findings;
    expect([items.length, items[0]?.title, more]).toEqual([5, 'Lamp 5', true]);
  });

  it('refuses an empty text, a very long one and other fields', async () => {
    for (const query of [
      '',
      '?text=',
      '?text=%20',
      `?text=${'x'.repeat(mostSearchText + 1)}`,
      '?text=a%00b',
      '?text=a&owner=me',
    ])
      expect((await lab.admin.client.call('get', `${lab.base}/search${query}`)).status, query).toBe(
        400,
      );
  });
});

describe('looking', () => {
  it('never writes the text to the log, also when it goes wrong', async () => {
    const secret = `quiet-lantern-${crypto.randomUUID()}`;
    await look(lab.admin, secret);
    await ask(lab.admin, secret + 'x'.repeat(mostSearchText));
    const query = vi.spyOn(pg.Client.prototype, 'query').mockImplementation(() => {
      throw new Error(`The database fell over ${secret}`);
    });
    expect((await ask(lab.admin, secret)).status).toBe(500);
    query.mockRestore();
    const lines = h.logs.join('');
    expect(lines).toContain('GET /orgs/:org/search');
    expect(lines).toContain('unexpected error');
    expect(lines).not.toContain('quiet-lantern');
  });

  it('takes a small number of queries that does not grow with what is found', async () => {
    const query = vi.spyOn(pg.Client.prototype, 'query');
    const count = async (text: string) => {
      query.mockClear();
      const found = names(await look(lab.manager, text)).length;
      return { found, queries: query.mock.calls.length };
    };
    const finding = await lightUp();
    for (let i = 0; i < 4; i++) await lab.createFinding({ title: `Lantern ${i}` });
    const all = await count('lantern');
    const none = await count('nothing has this name');
    const one = await count(`SD-${finding.number}`);
    query.mockRestore();
    expect([all.found, none.found, one.found]).toEqual([9, 0, 1]);
    // Prisma asks for the projects of tasks and the names of people only when it found some.
    expect(all.queries - none.queries).toBeLessThanOrEqual(2);
    expect(one.queries).toBe(none.queries);
  });

  it('has a limit of its own, above what the interface can reach', async () => {
    const perMinute = 60_000 / searchPause;
    for (let i = 0; i < perMinute; i++) await h.limits.use('search', lab.member.user.id);
    const res = await ask(lab.member, 'lantern');
    expect([res.status, res.body.error.code]).toEqual([429, 'TOO_MANY']);
    // Everything else still works, and so does the search of someone else.
    expect((await lab.member.client.call('get', `${lab.base}/findings`)).status).toBe(200);
    expect((await ask(lab.colleague, 'lantern')).status).toBe(200);
  });
});
