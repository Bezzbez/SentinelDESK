import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from './generated/client';
import { type ChainOf, sealEvents, sealKey } from './seal';

export { Prisma } from './generated/client';
export type * from './generated/client';
export * from './old';
export * from './seal';

type Transaction = Prisma.TransactionClient;

/** Tables that belong to people, not to an organization. */
type AccountTables =
  'user' | 'session' | 'oneTimeToken' | 'totpCredential' | 'recoveryCode' | 'securityEvent';
export type AccountDb = Pick<Transaction, AccountTables>;
/** Bound to one organization by row-level security. */
export type TenantDb = Transaction;

/** Bound to the chain of account events, which belong to no organization. */
export type AccountTrailDb = Pick<Transaction, 'securityEvent' | '$queryRaw' | '$executeRaw'>;

const options = { maxWait: 5_000, timeout: 10_000 };
/** Less than the 30 seconds that the web app waits for an answer. */
const snapshot = {
  ...options,
  timeout: 25_000,
  isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
};

/** The events that each open transaction still has to seal. */
const unsealed = new WeakMap<object, { audit: string[]; security: string[] }>();
function pendingOf(db: object) {
  const pending = unsealed.get(db);
  if (!pending) throw new Error('Events are saved in a transaction, together with the change.');
  return pending;
}

/**
 * The only way to save an event. It is sealed when the transaction ends, and PostgreSQL refuses to
 * save one without a seal.
 */
export async function saveAuditEvent(db: TenantDb, data: Prisma.AuditEventUncheckedCreateInput) {
  const pending = pendingOf(db);
  const event = await db.auditEvent.create({ data });
  pending.audit.push(event.id);
  return event;
}
/** The same for what happens to an account. */
export async function saveSecurityEvent(
  db: Pick<AccountDb, 'securityEvent'>,
  data: Prisma.SecurityEventUncheckedCreateInput,
) {
  const pending = pendingOf(db);
  const event = await db.securityEvent.create({ data });
  pending.security.push(event.id);
  return event;
}

interface Settings {
  /** The API's SECRET_KEY. The key of the seals is made from it. */
  secretKey: Uint8Array;
  /** Someone changed the end of a chain directly in the database. Null: the account events. */
  onBrokenChain?: (organizationId: ChainOf) => void;
}

/**
 * The raw client never leaves this file. Tenant rows are reachable only through
 * the functions below, each of which tells PostgreSQL whose rows may be seen.
 */
export function createDatabase(url: string, { secretKey, onBrokenChain = () => {} }: Settings) {
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url, max: 15 }) });
  const key = sealKey(secretKey);
  /** The last number of each chain. Going back while the API runs is noticed at once. */
  const reached = new Map<ChainOf, number>();

  const setLocal = (db: Transaction, name: string, value: string) =>
    db.$executeRaw`select set_config(${name}, ${value}, true)`;

  /**
   * Every transaction goes through here. The seals come last, after all other locks, so that they
   * cannot add a deadlock, and others wait only for the end of this one.
   */
  async function transaction<T>(
    setting: [name: string, value: string] | null,
    run: (db: Transaction) => Promise<T>,
    how: typeof options = options,
  ): Promise<T> {
    const organizationId = setting?.[0] === 'app.org_id' ? setting[1] : null;
    const sealed: { chain: ChainOf; number: number; broken: boolean }[] = [];
    const result = await prisma.$transaction(async (db) => {
      const pending = { audit: [] as string[], security: [] as string[] };
      unsealed.set(db, pending);
      if (setting) await setLocal(db, ...setting);
      const answer = await run(db);
      // Always the organization first, then the account events.
      const chains: [ChainOf, string[]][] = [
        [organizationId, pending.audit],
        [null, pending.security],
      ];
      for (const [chain, ids] of chains) {
        if (!ids.length) continue;
        const atLeast = reached.get(chain);
        sealed.push({ chain, ...(await sealEvents(db, key, chain, ids, { atLeast })) });
      }
      unsealed.delete(db);
      return answer;
    }, how);
    // Only what was really saved counts.
    for (const { chain, number, broken } of sealed) {
      reached.set(chain, broken ? number : Math.max(number, reached.get(chain) ?? 0));
      if (broken) onBrokenChain(chain);
    }
    return result;
  }

  return {
    accounts: prisma as AccountDb,
    accountsTransaction: <T>(run: (db: AccountDb) => Promise<T>) => transaction(null, run),
    /** Sees and changes rows of this organization only. */
    forOrganization: <T>(organizationId: string, run: (db: TenantDb) => Promise<T>) =>
      transaction(['app.org_id', organizationId], run),
    /** For many pages of one list: all of it is from the same moment, and nothing can change. */
    snapshotOf: <T>(organizationId: string, run: (db: TenantDb) => Promise<T>) =>
      transaction(
        ['app.org_id', organizationId],
        async (db) => {
          await db.$executeRaw`set transaction read only`;
          return run(db);
        },
        snapshot,
      ),
    /** Reads this person's own memberships and organizations. */
    forUser: <T>(
      userId: string,
      run: (db: Pick<TenantDb, 'membership' | 'organization'>) => Promise<T>,
    ) => transaction(['app.user_id', userId], run),
    /** Reads the one invitation with this token hash. */
    forInvitation: <T>(
      tokenHash: Uint8Array,
      run: (db: Pick<TenantDb, 'invitation'>) => Promise<T>,
    ) => transaction(['app.invitation_hash', Buffer.from(tokenHash).toString('hex')], run),
    /** Lists, suspends and restores organizations. Sees nothing inside them. */
    forPlatform: <T>(run: (db: Pick<TenantDb, 'organization'>) => Promise<T>) =>
      transaction(['app.platform', 'on'], run),
    /** Checks the account events and their seals, and removes old rows that belong to people. */
    forAccountTrail: <T>(run: (db: AccountTrailDb) => Promise<T>) =>
      transaction(['app.accounts', 'on'], run),
    close: () => prisma.$disconnect(),
  };
}

export type Database = ReturnType<typeof createDatabase>;
