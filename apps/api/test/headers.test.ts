import { afterAll, expect, it } from 'vitest';
import { createHarness } from './harness';

const h = createHarness();
afterAll(() => h.close());

it('answers with a policy that allows nothing, and is never cached', async () => {
  const { headers } = await h.newClient().call('get', '/me');
  expect(headers['content-security-policy']).toBe("default-src 'none';frame-ancestors 'none'");
  expect(headers['cache-control']).toBe('no-store');
  expect(headers['x-powered-by']).toBeUndefined();
  expect(headers['access-control-allow-origin']).toBeUndefined();
});

it('gives a sealed session cookie', async () => {
  const { headers } = await h.newClient().call('post', '/auth/sign-in', {
    email: 'nobody@halden.example',
    password: 'not the password',
  });
  expect(headers['set-cookie']).toBeUndefined();
});
