import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness } from '../../../test/harness';
import { createLab, day, type Lab } from './testing';

/**
 * docs/permissions.md, one call for each person and each action. 401 and other organizations are
 * in test/isolation.test.ts, which covers every route.
 */
const h = createHarness();
let lab: Lab;
let evidenceOf: (findingId: string) => Promise<string>;
beforeAll(async () => {
  lab = await createLab(h);
  evidenceOf = async (findingId) => {
    const { id } = await lab.inOrg((t) =>
      t.evidenceLink.create({
        data: {
          organizationId: lab.org.id,
          findingId,
          label: 'Screenshot',
          note: 'In the safe.',
          addedById: lab.admin.membershipId,
        },
      }),
    );
    return id;
  };
});
afterAll(() => h.close());

const people = [
  'admin',
  'manager',
  'auditor',
  'otherManager',
  'tester',
  'owner',
  'member',
  'colleague',
  'outsider',
] as const;
type Who = (typeof people)[number];
const reason = 'Decided in the weekly review.';
const all = (status: number) =>
  Object.fromEntries(people.map((who) => [who, status])) as Record<Who, number>;
/** Nobody but these two is kept from seeing the finding. */
const seen = (rest: Partial<Record<Who, number>>) => ({
  ...all(200),
  otherManager: 404,
  outsider: 404,
  ...rest,
});
const managersOnly = seen({ tester: 403, owner: 403, member: 403, colleague: 403 });

/** "confirm": critical, and waiting for the second person. */
type Start = 'open' | 'retest' | 'confirm' | 'closed';
async function findingThat(start: Start) {
  const status = start === 'closed' ? 'open' : start === 'confirm' ? 'retest' : start;
  const finding = await lab.createFinding({
    status,
    ...(start === 'confirm' && { severity: 'critical' }),
  });
  if (start === 'closed') await lab.close(finding);
  if (start === 'confirm') await lab.passRetest(finding);
  return finding;
}

type Case = [
  name: string,
  status: Start,
  action: (evidence: string) => [method: 'get' | 'post' | 'patch' | 'delete', path: string],
  body: (task: string) => object | undefined,
  expected: Record<Who, number>,
];
const cases: Case[] = [
  ['read', 'open', () => ['get', ''], () => undefined, seen({})],
  ['read the history', 'open', () => ['get', '/history'], () => undefined, seen({})],
  ['edit', 'open', () => ['patch', ''], () => ({ title: 'New title' }), managersOnly],
  [
    'link to another task',
    'open',
    () => ['post', '/task'],
    (taskId) => ({ taskId, reason }),
    // The auditor sees the finding but not the project that plans it.
    { ...managersOnly, auditor: 403 },
  ],
  [
    'start the fix',
    'open',
    () => ['post', '/status'],
    () => ({ status: 'in_progress' }),
    { ...managersOnly, owner: 200 },
  ],
  [
    'retest',
    'retest',
    () => ['post', '/retests'],
    () => ({ result: 'failed', notes: 'Still readable as another customer.' }),
    { ...managersOnly, tester: 200 },
  ],
  [
    'confirm a retest',
    'confirm',
    () => ['post', '/confirmation'],
    () => ({ confirmed: true }),
    managersOnly,
  ],
  [
    'send a retest back',
    'confirm',
    () => ['post', '/confirmation'],
    () => ({ confirmed: false, notes: 'The export still shows it.' }),
    managersOnly,
  ],
  [
    'close without a fix',
    'open',
    () => ['post', '/closure'],
    () => ({ kind: 'false_alarm', reason }),
    managersOnly,
  ],
  [
    'reopen',
    'closed',
    () => ['post', '/reopen'],
    () => ({ reason }),
    { ...managersOnly, tester: 200 },
  ],
  [
    'add evidence',
    'open',
    () => ['post', '/evidence'],
    () => ({ label: 'Request log', note: 'In the safe.' }),
    { ...managersOnly, tester: 200, owner: 200 },
  ],
  [
    'remove the evidence of someone else',
    'open',
    (id) => ['delete', `/evidence/${id}`],
    () => undefined,
    { ...managersOnly, admin: 204, manager: 204, auditor: 204 },
  ],
];

describe.each(cases)('%s', (_name, status, action, body, expected) => {
  it.each(people)('as %s', async (who) => {
    const other = await h.createTask(lab.org, lab.project, lab.member);
    const finding = await findingThat(status);
    const [method, path] = action(await evidenceOf(finding.id));
    const { version } = await lab.now(finding);
    const content = body(other.id);
    const res = await lab[who].client.call(
      method,
      finding.url + path,
      content && (path === '/evidence' ? content : { ...content, version }),
    );
    expect(res.status, JSON.stringify(res.body)).toBe(expected[who]);
    if (expected[who] >= 400) expect((await lab.now(finding)).version).toBe(version);
  });
});

it.each(people)('plans the fix as %s', async (who) => {
  // Seen by everyone through this: it belongs to an assessment they take part in, or is theirs.
  const { id } = await lab.createAssessment([lab[who]]);
  const finding = await lab.createFinding({ task: null, assessmentId: id });
  const body = {
    project: lab.project.slug,
    title: 'Scope the Reports API',
    ownerId: lab.member.membershipId,
    startsOn: day(0),
    endsOn: day(5),
    version: 1,
  };
  const res = await lab[who].client.call('post', `${finding.url}/plan`, body);
  const expected: Partial<Record<Who, number>> = {
    admin: 200,
    manager: 200,
    // Managers, but the project is hidden from them.
    auditor: 404,
    otherManager: 404,
  };
  expect(res.status, JSON.stringify(res.body)).toBe(expected[who] ?? 403);
});

const assessmentCases = [
  ['read', 'get', '', undefined, 200, 200],
  ['edit', 'patch', '', { name: 'New name', version: 1 }, 200, 403],
  ['change who takes part', 'post', '/participants', {}, 200, 403],
  ['complete', 'post', '/status', { status: 'completed', version: 1 }, 200, 403],
  ['open the report', 'get', '/report', undefined, 200, 403],
] as const;
describe.each(assessmentCases)(
  '%s an assessment',
  (_name, method, path, body, asManager, asMember) => {
    it.each(people)('as %s', async (who) => {
      const { url } = await lab.createAssessment([lab.auditor, lab.tester]);
      const res = await lab[who].client.call(method, url + path, body);
      const expected: Partial<Record<Who, number>> = {
        admin: asManager,
        auditor: asManager,
        tester: asMember,
      };
      expect(res.status, JSON.stringify(res.body)).toBe(expected[who] ?? 404);
    });
  },
);

it.each(people)('adds a finding as %s', async (who) => {
  const { url, system } = await lab.createAssessment([lab.auditor, lab.tester]);
  const res = await lab[who].client.call('post', `${url}/findings`, {
    title: 'Tokens never expire',
    systemId: system.id,
    severity: 'high',
    ownerId: lab.owner.membershipId,
    dueOn: day(9),
  });
  const allowed = ['admin', 'auditor', 'tester'].includes(who);
  expect(res.status, JSON.stringify(res.body)).toBe(allowed ? 200 : 404);
});

it.each([
  ['get', '/systems', undefined],
  ['post', '/systems', { name: 'x', kind: 'api' }],
  ['post', '/assessments', { name: 'Spring', startsOn: day(0), endsOn: day(9) }],
] as const)('%s %s is for admins and managers', async (method, path, body) => {
  const named = () => body && { ...body, name: `${body.name} ${crypto.randomUUID()}` };
  for (const who of ['admin', 'manager', 'otherManager'] as const)
    expect((await lab[who].client.call(method, lab.base + path, named())).status, who).toBe(200);
  for (const who of ['tester', 'owner', 'outsider'] as const)
    expect((await lab[who].client.call(method, lab.base + path, named())).status, who).toBe(403);
});

it('changes a system as an admin or manager only', async () => {
  const url = `${lab.base}/systems/${lab.system.id}`;
  const as = (who: Who, version: number) =>
    lab[who].client.call('patch', url, { environment: version % 2 ? 'staging' : 'test', version });
  expect((await as('tester', 1)).status).toBe(403);
  expect((await as('otherManager', 1)).status).toBe(200);
  expect((await as('admin', 2)).status).toBe(200);
});

it.each(
  people
    .filter((who) => who !== 'otherManager' && who !== 'outsider')
    .flatMap((who) =>
      (['open', 'retest', 'confirm', 'closed'] as const).map((s) => [who, s] as const),
    ),
)('says in `may` exactly what the API then accepts from %s when it is %s', async (who, status) => {
  const actions = {
    edit: ['patch', '', { title: 'Yet another title' }],
    relax: ['patch', '', { dueOn: day(200), reason }],
    lower: ['patch', '', { severity: 'low', reason }],
    advance: ['post', '/status', { status: 'in_progress' }],
    closeWithoutFix: ['post', '/closure', { kind: 'false_alarm', reason }],
    retest: ['post', '/retests', { result: 'failed', notes: 'Still readable by others.' }],
    confirm: ['post', '/confirmation', { confirmed: true }],
    reopen: ['post', '/reopen', { reason }],
    addEvidence: ['post', '/evidence', { label: 'Log', note: 'In the safe.' }],
  } as const;
  for (const [name, [method, path, body]] of Object.entries(actions)) {
    const finding = await findingThat(status);
    const { client } = lab[who];
    const { may, version } = (await client.call('get', finding.url)).body;
    const res = await client.call(
      method,
      finding.url + path,
      name === 'addEvidence' ? body : { ...body, version },
    );
    expect(res.status === 200, `${name}: ${res.status}`).toBe(may[name]);
  }
});
