import { problems } from '@sentineldesk/contracts';
import { expect, test, vi } from 'vitest';
import { placesIn, plainPage, reportProblem } from './report-problem';

test('a report has no names, ids or messages in it', async () => {
  expect(plainPage('/o/halden/tasks/3f0e6c1e-7f0b-4c43-9d53-0a3f5b1f0001')).toBe('/o/:/tasks/:');
  expect(plainPage('/o/halden/projects/secret-merger')).toBe('/o/:/projects/:');
  expect(plainPage('/')).toBe('/');
  const stack = [
    'TypeError: cannot read Acme password',
    '    at Page (http://localhost:3000/_next/static/chunks/0a-b_c.js:1:2345)',
    '    at http://localhost:3000/_next/static/chunks/d.js?token=x:2:1',
  ].join('\n');
  expect(placesIn(stack)).toEqual(['/_next/static/chunks/0a-b_c.js:1:2345']);

  const fetched = vi.fn(
    async (_url: string, _init: RequestInit) => new Response(null, { status: 204 }),
  );
  vi.stubGlobal('fetch', fetched);
  const error = new TypeError('Acme password');
  error.stack = stack;
  reportProblem(error);
  await vi.waitFor(() => expect(fetched).toHaveBeenCalledOnce());
  const body: unknown = JSON.parse(String(fetched.mock.calls[0]![1].body));
  expect(problems.report.body.parse(body)).toEqual({
    kind: 'TypeError',
    page: '/',
    at: ['/_next/static/chunks/0a-b_c.js:1:2345'],
  });
});
