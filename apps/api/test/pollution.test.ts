import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createApp } from '../src/core/app';
import { route } from '../src/core/route';
import { routes } from '../src/routes';
import { createHarness, type Org } from './harness';

/** ASVS V15.3.6: names that every object has must stay ordinary names, or be refused. */
const h = createHarness();
let org: Org;
let admin: Awaited<ReturnType<typeof h.createPerson>>;
beforeAll(async () => {
  org = await h.createOrg();
  admin = await h.createPerson(org, 'admin');
});
afterAll(() => h.close());

const headers = {
  Origin: 'http://localhost:3000',
  'X-SentinelDesk': '1',
  'Content-Type': 'application/json',
};
/** As text, because a literal in the code would not make a field with the name __proto__. */
const send = (app: typeof h.app, method: 'post' | 'patch', path: string, text: string) =>
  request(app)
    [method](`/api/v1${path}`)
    .set({ ...headers, Cookie: admin.client.cookie })
    .send(text);
const untouched = () => {
  expect(({} as { role?: string }).role).toBeUndefined();
  expect(Object.keys(Object.prototype)).toEqual([]);
};

describe('a body with the name of something every object has', () => {
  const names = ['__proto__', 'constructor', 'prototype'];

  it.each(names)('%s is refused by every route that takes one', async (name) => {
    const writing = routes.filter(({ endpoint }) => endpoint.body);
    expect(writing.length).toBeGreaterThan(20);
    for (const { endpoint } of writing) {
      const text = `{"${name}":{"role":"admin"}}`;
      const { success } = endpoint.body!.safeParse(JSON.parse(text));
      expect(success, `${endpoint.method} ${endpoint.path}`).toBe(false);
    }
    untouched();
  });

  it.each(names)('%s next to right fields changes nothing', async (name) => {
    const path = `/orgs/${org.slug}`;
    const text = `{"name":"Renamed","version":1,"${name}":{"timeZone":"Asia/Tokyo","role":"admin"}}`;
    const answer = await send(h.app, 'patch', path, text);
    expect(answer.status).toBe(400);
    const now = await admin.client.call('get', path);
    expect(now.body.name).toBe(org.name);
    untouched();
  });

  it('is refused by routes without a body, and in the address', async () => {
    const text = '{"__proto__":{"role":"admin"}}';
    expect((await send(h.app, 'post', '/auth/setup/email', text)).status).toBe(400);
    for (const query of [
      '__proto__[role]=admin',
      '__proto__=x',
      'constructor[prototype][role]=x',
    ]) {
      const answer = await admin.client.call('get', `/orgs/${org.slug}/members?${query}`);
      expect(answer.status, query).toBe(400);
    }
    untouched();
  });
});

it('names a wrong field, whatever it is called', async () => {
  const endpoint = {
    method: 'POST' as const,
    path: '/strange',
    body: z.record(z.string(), z.strictObject({ size: z.int('A number.') })),
  };
  const app = createApp({ ...h, log: { info: () => {}, error: () => {} } } as never, [
    route(endpoint, 'public', async () => {}),
  ]);
  const answer = await send(app, 'post', '/strange', '{"constructor":{"size":"a"}}');
  expect(answer.status).toBe(400);
  expect(answer.body.error.fields).toEqual({ 'constructor.size': 'A number.' });
  const whole = await send(app, 'post', '/strange', '{"constructor":1,"toString":2}');
  expect(Object.keys(whole.body.error.fields).toSorted()).toEqual(['constructor', 'toString']);
});
