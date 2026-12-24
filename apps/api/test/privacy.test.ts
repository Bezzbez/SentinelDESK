import { afterAll, expect, it } from 'vitest';
import { hashPassword } from '../src/modules/auth/passwords';
import { createHarness } from './harness';

const h = createHarness();
afterAll(() => h.close());

it('logs that an email failed without saying to whom', async () => {
  const { user } = await h.createPerson();
  h.breakMail(Object.assign(new Error(`550 no mailbox ${user.email}`), { code: 'EENVELOPE' }));
  const res = await h.newClient().call('post', '/auth/password-reset', { email: user.email });
  expect(res.status).toBe(204);
  await expect
    .poll(() => h.logs.filter((line) => line.includes('follow-up failed')))
    .toHaveLength(1);
  h.breakMail(null);
  expect(h.logs.join('')).toContain('EENVELOPE');
  expect(h.logs.join('')).not.toContain(user.email);
});

it('takes as long for an unknown email as for a wrong password', async () => {
  const passwordHash = await hashPassword('copper lantern over quiet water');
  const time = async (email: string) => {
    const client = h.newClient();
    const start = performance.now();
    const res = await client.call('post', '/auth/sign-in', {
      email,
      password: 'not the right password',
    });
    expect(res.status).toBe(401);
    return performance.now() - start;
  };
  const known: number[] = [];
  const unknown: number[] = [];
  // Taking turns, so a busy computer slows both alike.
  for (let i = 0; i < 40; i++) {
    const { user } = await h.createPerson(undefined, 'member', { passwordHash });
    known.push(await time(user.email));
    unknown.push(await time(`nobody-${i}@halden.example`));
  }
  const median = (list: number[]) => list.sort((a, b) => a - b)[list.length >> 1]!;
  const ratio = median(unknown) / median(known);
  // Skipping the password hash for unknown emails would make this about a third.
  expect(ratio, `known ${median(known)} ms, unknown ${median(unknown)} ms`).toBeGreaterThan(0.75);
  expect(ratio).toBeLessThan(1.33);
});
