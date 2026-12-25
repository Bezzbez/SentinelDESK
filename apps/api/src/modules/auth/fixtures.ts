import { randomUUID } from 'node:crypto';
import type { Role } from '@sentineldesk/contracts';
import { Secret, TOTP } from 'otpauth';
import { expect } from 'vitest';
import type { Client, createHarness, Org } from '../../../test/harness';
import { encrypt, hashToken } from '../../core/crypto';
import { hashPassword } from './passwords';

/** For tests only: people with a password and an authenticator app. */
export function accountKit(h: ReturnType<typeof createHarness>) {
  const used = new Set<string>();
  const remember = (...values: string[]) => values.forEach((value) => used.add(value));

  const newPassword = () => {
    const password = `Walnut ${randomUUID()}`;
    remember(password);
    return password;
  };

  /** The code an app shows now, or `steps` of 30 seconds from now. */
  const code = (secret: string, steps = 0) => {
    const value = new TOTP({ secret: Secret.fromBase32(secret) }).generate({
      timestamp: Date.now() + steps * 30_000,
    });
    remember(value);
    return value;
  };

  /** Has a password but no authenticator yet. `client` is already fully signed in. */
  const person = async (org?: Org, role: Role = 'member') => {
    const password = newPassword();
    const made = await h.createPerson(org, role, { passwordHash: await hashPassword(password) });
    remember(made.user.email);
    return { ...made, password };
  };

  const addApp = async (userId: string) => {
    const secret = new Secret({ size: 20 }).base32;
    remember(secret);
    const { data, keyId } = encrypt(h.config, secret, userId);
    await h.db.accounts.totpCredential.create({
      data: { userId, secret: data, keyId, confirmedAt: new Date() },
    });
    return secret;
  };

  const personWithApp = async (org?: Org, role: Role = 'member') => {
    const made = await person(org, role);
    return { ...made, secret: await addApp(made.user.id) };
  };

  const signIn = (client: Client, email: string, password: string) => {
    remember(email, password);
    return client.call('post', '/auth/sign-in', { email, password });
  };

  /** A new browser that has passed the password step only. */
  const passwordStep = async (who: { user: { email: string }; password: string }) => {
    const client = h.newClient();
    expect((await signIn(client, who.user.email, who.password)).status).toBe(200);
    return client;
  };

  /** The same, in a browser that also proved the email, so it can add an app. */
  const atSetup = async (who: { user: { id: string; email: string }; password: string }) => {
    const client = await passwordStep(who);
    await h.db.accounts.session.updateMany({
      where: { userId: who.user.id, tokenHash: hashToken(client.cookie.split('=')[1]!) },
      data: { emailProvenAt: new Date() },
    });
    return client;
  };

  const withCookie = (cookie: string) => {
    const client = h.newClient();
    client.cookie = cookie;
    return client;
  };

  /** In alphabetical order, because two events can share a millisecond. */
  const events = async (userId: string) =>
    (await h.db.accounts.securityEvent.findMany({ where: { userId } })).map((e) => e.kind).sort();

  /** Whole words only, so that a code cannot match part of a timestamp or id by chance. */
  const expectCleanLogs = () => {
    const text = h.logs.join('\n');
    expect(text).toContain('/auth/');
    expect(used.size).toBeGreaterThan(0);
    for (const value of used) {
      const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      expect(
        new RegExp(`(?<![\\w-])${escaped}(?![\\w-])`).test(text),
        'a secret or email is in the logs',
      ).toBe(false);
    }
  };

  return {
    remember,
    newPassword,
    code,
    person,
    addApp,
    personWithApp,
    signIn,
    passwordStep,
    atSetup,
    withCookie,
    events,
    expectCleanLogs,
  };
}

/** Avoids starting right before the app shows a new code, which would shift every step by one. */
export async function awayFromStepEdge() {
  const left = 30_000 - (Date.now() % 30_000);
  if (left < 5_000) await new Promise((resolve) => setTimeout(resolve, left + 50));
}
