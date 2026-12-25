import { afterAll, expect, it } from 'vitest';
import { createHarness } from '../../../test/harness';

const h = createHarness();
afterAll(() => h.close());

const report = {
  kind: 'TypeError',
  page: '/o/:/tasks/:',
  at: ['/_next/static/chunks/0a-b_c.js:1:2345'],
};

it('writes the kind and place of a fault to the log, also from someone signed out', async () => {
  const client = h.newClient();
  expect((await client.call('post', '/problems', report)).status).toBe(204);
  const line = h.logs.find((text) => text.includes('browser error'))!;
  expect(JSON.parse(line)).toMatchObject(report);
  expect(line).not.toContain(client.ip);
});

it.each([
  { ...report, kind: 'Acme password: hunter2' },
  { ...report, page: '/o/Halden Systems' },
  { ...report, at: ['line\nbreak:1:1'] },
  { ...report, at: Array(9).fill(report.at[0]) },
  { ...report, message: 'anything else' },
])('refuses anything that could carry text: %j', async (body) => {
  expect((await h.newClient().call('post', '/problems', body)).status).toBe(400);
});

it('stops a flood from one place', async () => {
  const client = h.newClient();
  const answers = [];
  for (let n = 0; n < 21; n++)
    answers.push((await client.call('post', '/problems', report)).status);
  expect(answers.slice(0, 20).every((status) => status === 204)).toBe(true);
  expect(answers[20]).toBe(429);
});
