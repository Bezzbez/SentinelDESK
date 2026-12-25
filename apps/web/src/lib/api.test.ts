import { auth, me, organizations, tasks } from '@sentineldesk/contracts';
import { beforeEach, expect, test, vi } from 'vitest';
import { ApiFailure, call } from './api';

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

const answer = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status });
const sent = () => {
  const [url, init] = fetchMock.mock.calls[0] ?? [];
  return { url, init, headers: new Headers(init?.headers) };
};
const id = '3f0e6c1e-7f0b-4c43-9d53-0a3f5b1f2c11';
const organization = { name: 'Halden', slug: 'halden', timeZone: 'UTC', version: 3 };

test('a change carries the header, JSON and the filled-in address', async () => {
  const member = { id, name: 'Jun Park', role: 'manager' };
  fetchMock.mockResolvedValue(answer(200, member));
  const result = await call(organizations.changeRole, {
    params: { org: 'halden', id },
    body: { role: 'manager', version: 2 },
  });

  const { url, init, headers } = sent();
  expect(url).toBe(`/api/v1/orgs/halden/members/${id}`);
  expect(init?.method).toBe('PATCH');
  expect(headers.get('X-SentinelDesk')).toBe('1');
  expect(headers.get('Content-Type')).toBe('application/json');
  expect(init?.body).toBe('{"role":"manager","version":2}');
  expect(result).toEqual(member);
});

test('a change without values still sends JSON, and 204 gives nothing back', async () => {
  fetchMock.mockResolvedValue(answer(204));
  await expect(call(auth.signOut, { body: {} })).resolves.toBeUndefined();
  expect(sent().init?.body).toBe('{}');
});

test('a read has no body', async () => {
  fetchMock.mockResolvedValue(answer(200, organization));
  await expect(call(organizations.get, { params: { org: 'halden' } })).resolves.toEqual(
    organization,
  );
  expect(sent().init?.body).toBeUndefined();
  expect(sent().headers.has('Content-Type')).toBe(false);
});

test('filters are sent in the address, without the ones left out', async () => {
  fetchMock.mockResolvedValue(answer(200, { tasks: [], next: null }));
  await call(tasks.list, {
    params: { org: 'halden' },
    query: { owner: 'me', late: 'true', search: 'a&b c', status: undefined, limit: 100 },
  });
  expect(sent().url).toBe('/api/v1/orgs/halden/tasks?owner=me&late=true&search=a%26b+c&limit=100');
});

test('an address that is not a slug is "not found" and sends nothing', async () => {
  await expect(call(organizations.get, { params: { org: '../me' } })).rejects.toMatchObject({
    status: 404,
    code: 'NOT_FOUND',
  });
  expect(fetchMock).not.toHaveBeenCalled();
});

test("the API's error keeps its code, message, fields and request id", async () => {
  fetchMock.mockResolvedValue(
    answer(400, {
      error: { code: 'INVALID', message: 'Check it.', fields: { email: 'Bad' }, requestId: 'r1' },
    }),
  );
  const failure = await call(auth.requestReset, { body: { email: 'a@b.example' } }).catch((e) => e);
  expect(failure).toBeInstanceOf(ApiFailure);
  expect(failure).toMatchObject({
    status: 400,
    code: 'INVALID',
    message: 'Check it.',
    fields: { email: 'Bad' },
    requestId: 'r1',
  });
});

test('no connection, a proxy error and an unknown answer each get clear words', async () => {
  fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
  await expect(call(me.get)).rejects.toMatchObject({ status: 0, code: 'NETWORK' });

  fetchMock.mockResolvedValueOnce(new Response('Internal Server Error', { status: 500 }));
  await expect(call(me.get)).rejects.toMatchObject({ status: 500, code: 'UNEXPECTED' });

  fetchMock.mockResolvedValueOnce(answer(200, { surprise: true }));
  await expect(call(me.get)).rejects.toMatchObject({ code: 'UNEXPECTED' });
});
