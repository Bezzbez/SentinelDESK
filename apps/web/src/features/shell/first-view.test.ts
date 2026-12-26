// @vitest-environment node
import { AsyncLocalStorage } from 'node:async_hooks';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { firstView } from './first-view';

interface Visit {
  headers: Record<string, string>;
  session?: string;
}
const { visits } = vi.hoisted(() => ({
  visits: { now: undefined as AsyncLocalStorage<Visit> | undefined },
}));
vi.mock('next/headers', () => ({
  headers: async () => new Headers(visits.now!.getStore()!.headers),
  cookies: async () => ({
    get: (name: string) => {
      const { session } = visits.now!.getStore()!;
      return name === '__Host-session' && session ? { value: session } : undefined;
    },
  }),
}));

const mara = 'm'.repeat(43);
const jun = 'j'.repeat(43);
const names: Record<string, string> = { [mara]: 'Mara', [jun]: 'Jun' };
const id = '01a2ae48-6284-71be-afeb-b704fa06bf17';

let asked: { url: string; headers: Headers }[];
let stage: string;
let refuse: RegExp | undefined;
beforeEach(() => {
  visits.now = new AsyncLocalStorage();
  asked = [];
  stage = 'full';
  refuse = undefined;
  vi.stubEnv('API_ORIGIN', 'http://api.test');
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const headers = new Headers(init.headers);
    asked.push({ url: url.replace('http://api.test/api/v1', ''), headers });
    const name = names[headers.get('cookie')!.replace('__Host-session=', '')];
    // Answers of several people arrive mixed.
    await new Promise((done) => setTimeout(done, Math.random() * 20));
    if (!name || refuse?.test(url))
      return Response.json(
        { error: { code: 'SIGNED_OUT', message: '', requestId: '1' } },
        { status: 401 },
      );
    if (url.endsWith('/me'))
      return Response.json({
        stage,
        user: { id, name, email: `${name}@halden.example`, isPlatformAdmin: false },
        organizations: [{ slug: 'halden', name: `${name}'s`, role: 'member', membershipId: id }],
      });
    if (url.endsWith('/unread')) return Response.json({ unread: name.length, newest: null });
    return Response.json({ projects: [], next: null });
  });
});
afterEach(() => vi.unstubAllEnvs());

const visit = (session: string | undefined, headers: Record<string, string | undefined> = {}) =>
  visits.now!.run(
    {
      session,
      headers: Object.fromEntries(
        Object.entries({
          'sec-fetch-dest': 'document',
          'x-forwarded-for': '203.0.113.7',
          'x-page-address': '/o/halden/projects',
          ...headers,
        }).filter((entry): entry is [string, string] => entry[1] !== undefined),
      ),
    },
    firstView,
  );

test('the first page brings who is signed in and what it shows', async () => {
  const answers = await visit(mara);
  expect(answers.map(({ key }) => key)).toEqual([
    ['me'],
    ['organization', 'halden', 'notifications', 'unread'],
    ['organization', 'halden', 'projects', 'list', 'active', ''],
  ]);
  expect(asked.map(({ url }) => url)).toEqual([
    '/me',
    '/orgs/halden/notifications/unread',
    '/orgs/halden/projects?status=active',
  ]);
});

test('the API sees the visitor: their session, their address and nothing else', async () => {
  await visit(mara, {
    cookie: '__Host-email-proof=secret',
    authorization: 'x',
    forwarded: 'for=1',
  });
  for (const { headers } of asked)
    expect(Object.fromEntries(headers)).toEqual({
      accept: 'application/json',
      cookie: `__Host-session=${mara}`,
      'x-forwarded-for': '203.0.113.7',
    });
});

test('people who come at the same moment only get their own answers', async () => {
  const people = Array.from({ length: 40 }, (_, i) => (i % 2 ? mara : jun));
  const all = await Promise.all(people.map((session) => visit(session)));
  for (const [i, answers] of all.entries()) {
    const name = names[people[i]!]!;
    const text = JSON.stringify(answers);
    expect(text).toContain(`${name}@halden.example`);
    expect(text).toContain(`"unread":${name.length}`);
    expect(text).not.toContain(name === 'Mara' ? 'Jun' : 'Mara');
  }
});

test.each([
  ['nobody is signed in', undefined, {}],
  ['the cookie is not one of ours', `${mara}\r\nX-Forwarded-For: 1.1.1.1`, {}],
  ['only a part of a page is loaded', mara, { 'sec-fetch-dest': 'empty' }],
  ['the browser does not say what it loads', mara, { 'sec-fetch-dest': undefined }],
  ['the address of the visitor is not known', mara, { 'x-forwarded-for': undefined }],
])('the API is not asked when %s', async (_, session, headers) => {
  expect(await visit(session, headers)).toEqual([]);
  expect(asked).toEqual([]);
});

test('a session that ended or needs its code is left to the browser', async () => {
  expect(await visit('x'.repeat(43))).toEqual([]);
  stage = 'code';
  expect(await visit(mara)).toEqual([]);
});

test('an answer that did not come is left out, and the browser asks for it', async () => {
  refuse = /projects/;
  expect((await visit(mara)).map(({ key }) => key.at(-1))).toEqual(['me', 'unread']);
});
