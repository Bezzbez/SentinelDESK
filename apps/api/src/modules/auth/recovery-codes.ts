import { randomBytes } from 'node:crypto';
import type { AccountDb } from '@sentineldesk/database';
import { hashRaw } from '@node-rs/argon2';
import { argon2Cost } from './passwords';

const amount = 10;
/** 32 characters without 0, O, 1 and I, which look alike on paper. */
const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/*
 * 10 characters are 50 random bits. ASVS V6.5.2 allows a plain hash only from 112 bits, so
 * these get Argon2id. The salt is the person's id, which holds 74 random bits (32 are needed).
 * One salt per person means one hash per attempt, and the database can find and use up the
 * code in a single step.
 */
const hashCode = async (userId: string, code: string) =>
  new Uint8Array(
    await hashRaw(code, { ...argon2Cost, salt: Buffer.from(userId.replaceAll('-', ''), 'hex') }),
  );

const newCode = () => [...randomBytes(10)].map((byte) => alphabet[byte % alphabet.length]).join('');

/** Slow on purpose, so call it before opening a transaction. */
export async function newRecoveryCodes(userId: string) {
  const codes = new Set<string>();
  while (codes.size < amount) codes.add(newCode());
  const plain = [...codes];
  return {
    codes: plain.map((code) => `${code.slice(0, 5)}-${code.slice(5)}`),
    hashes: await Promise.all(plain.map((code) => hashCode(userId, code))),
  };
}

/** The old codes stop working. */
export async function saveRecoveryCodes(
  db: AccountDb,
  userId: string,
  hashes: Uint8Array<ArrayBuffer>[],
) {
  await db.recoveryCode.deleteMany({ where: { userId } });
  await db.recoveryCode.createMany({ data: hashes.map((codeHash) => ({ userId, codeHash })) });
}

/** `code` is in capitals without spaces or hyphens. */
export async function redeemRecoveryCode(
  db: AccountDb,
  userId: string,
  code: string,
): Promise<boolean> {
  const { count } = await db.recoveryCode.updateMany({
    where: { userId, codeHash: await hashCode(userId, code), usedAt: null },
    data: { usedAt: new Date() },
  });
  return count === 1;
}
