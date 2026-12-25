import {
  type ChainOf,
  type Database,
  endsByKey,
  sealKey,
  sealsByKey,
  type TakenOver,
  takeOver,
} from '@sentineldesk/database';
import { decrypt, encrypt, keyId, type Keys } from '../core/crypto';
import { listChains } from './audit-trail';
import { UsageError } from './run';

/** The key with this name among those in the settings. */
export function findKey(keys: Keys, name: string) {
  const found = [keys.SECRET_KEY, ...keys.OLD_SECRET_KEYS].find((key) => keyId(key) === name);
  if (!found)
    throw new UsageError('No key in the settings has this name. "pnpm keys:status" lists them.');
  return found;
}

// ---------- The audit trail ----------

/**
 * Lets the trail go on with the key in use. Only the ends of one replaced key are accepted, and
 * only because a person asked: an API that did this by itself would also accept an end that was
 * written by someone who knows that key. Can be stopped and started again.
 */
export async function takeOverTrail(
  db: Database,
  keys: Keys,
  { from, lost = false }: { from?: string | undefined; lost?: boolean } = {},
): Promise<Record<TakenOver, number>> {
  const before = from === undefined ? keys.OLD_SECRET_KEYS[0] : findKey(keys, from);
  const [key, old] = [sealKey(keys.SECRET_KEY), before && sealKey(before)];
  const results: Record<TakenOver, number> = {
    nothing: 0,
    already: 0,
    done: 0,
    'other key': 0,
    lost: 0,
  };
  const one = (chain: ChainOf) =>
    chain
      ? db.forOrganization(chain, (t) => takeOver(t, key, old, chain, { lost }))
      : db.forAccountTrail((t) => takeOver(t, key, old, null, { lost }));
  for (const chain of await listChains(db)) results[await one(chain)] += 1;
  return results;
}

// ---------- The secrets of authenticator apps ----------

/** Needs another key than the one in use, or does not say which one. */
const notRenewed = (current: string) => ({
  OR: [
    { keyId: null },
    { keyId: { not: current } },
    { nextSecret: { not: null }, OR: [{ nextKeyId: null }, { nextKeyId: { not: current } }] },
  ],
});

/**
 * Encrypts the secrets of all authenticator apps again with the key in use. Each person is saved
 * on their own, so it can be stopped and started again, also while the API runs.
 */
export async function renewSecrets(
  db: Database,
  keys: Keys,
  size = 200,
): Promise<{ renewed: number; unreadable: string[] }> {
  const current = keyId(keys.SECRET_KEY);
  const unreadable: string[] = [];
  let renewed = 0;
  let after: string | undefined;
  for (;;) {
    const rows = await db.accounts.totpCredential.findMany({
      where: { ...notRenewed(current), ...(after && { userId: { gt: after } }) },
      select: { userId: true },
      orderBy: { userId: 'asc' },
      take: size,
    });
    for (const { userId } of rows) {
      const result = await renewSecret(db, keys, userId);
      if (result === 'unreadable') unreadable.push(userId);
      if (result === 'renewed') renewed += 1;
    }
    if (rows.length < size) return { renewed, unreadable };
    after = rows.at(-1)!.userId;
  }
}

function renewSecret(db: Database, keys: Keys, userId: string) {
  const current = keyId(keys.SECRET_KEY);
  const again = (data: Uint8Array<ArrayBuffer>, id: string | null) =>
    id === current
      ? { data, keyId: id }
      : encrypt(keys, decrypt(keys, { data, keyId: id }, userId), userId);
  return db.accountsTransaction(async (tx) => {
    // Everything that reads a secret to check a code waits for this lock, so that nobody's code
    // fails because the secret changed its form in between. Suspended people are renewed too.
    await tx.user.updateMany({ where: { id: userId }, data: { updatedAt: new Date() } });
    const found = await tx.totpCredential.findUnique({ where: { userId } });
    if (!found) return 'gone';
    let secret, next;
    try {
      secret = again(found.secret, found.keyId);
      next = found.nextSecret && again(found.nextSecret, found.nextKeyId);
    } catch {
      return 'unreadable';
    }
    // Starting the setup does not take that lock. If it saved another secret meanwhile, that one
    // stays: it was written with the key of the API that runs now.
    const { count } = await tx.totpCredential.updateMany({
      where: { userId, secret: found.secret, nextSecret: found.nextSecret },
      data: {
        secret: secret.data,
        keyId: secret.keyId,
        ...(next && { nextSecret: next.data, nextKeyId: next.keyId }),
      },
    });
    return count ? 'renewed' : 'changed';
  });
}

// ---------- What is still needed ----------

export interface KeyUse {
  id: string;
  place: 'in use' | 'old' | 'not in the settings';
  /** Authenticator secrets that can be read only with it. */
  secrets: number;
  accountEvents: number;
  organizationEvents: number;
  /** Trails whose end it sealed. */
  ends: number;
}

export async function keysInUse(
  db: Database,
  keys: Keys,
): Promise<{ keys: KeyUse[]; unnamed: number }> {
  const uses = new Map<string, KeyUse>();
  const use = (id: string, place: KeyUse['place'] = 'not in the settings') => {
    const known = uses.get(id);
    if (known) return known;
    const fresh = { id, place, secrets: 0, accountEvents: 0, organizationEvents: 0, ends: 0 };
    uses.set(id, fresh);
    return fresh;
  };
  use(keyId(keys.SECRET_KEY), 'in use');
  for (const key of keys.OLD_SECRET_KEYS) use(keyId(key), 'old');

  let unnamed = 0;
  const secrets = await db.accounts.totpCredential.groupBy({ by: ['keyId'], _count: true });
  const next = await db.accounts.totpCredential.groupBy({
    by: ['nextKeyId'],
    where: { nextSecret: { not: null } },
    _count: true,
  });
  for (const [id, count] of [
    ...secrets.map((row) => [row.keyId, row._count] as const),
    ...next.map((row) => [row.nextKeyId, row._count] as const),
  ])
    if (id === null) unnamed += count;
    else use(id).secrets += count;
  for (const row of await db.forAccountTrail(sealsByKey)) {
    use(row.keyId).accountEvents += row.accounts;
    use(row.keyId).organizationEvents += row.organizations;
  }
  for (const row of await db.forAccountTrail(endsByKey)) use(row.keyId).ends += row.amount;
  return { keys: [...uses.values()], unnamed };
}
