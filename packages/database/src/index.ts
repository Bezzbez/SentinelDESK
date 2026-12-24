import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from './generated/client';

export { Prisma } from './generated/client';
export type * from './generated/client';

type Transaction = Prisma.TransactionClient;

/** Tables that belong to people, not to an organization. */
type AccountTables =
  'user' | 'session' | 'oneTimeToken' | 'totpCredential' | 'recoveryCode' | 'securityEvent';
export type AccountDb = Pick<Transaction, AccountTables>;
/** Bound to one organization by row-level security. */
export type TenantDb = Transaction;

const options = { maxWait: 5_000, timeout: 10_000 };

/**
 * The raw client never leaves this file. Tenant rows are reachable only through
 * the functions below, each of which tells PostgreSQL whose rows may be seen.
 */
export function createDatabase(url: string) {
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url, max: 15 }) });

  const scoped = <T>(name: string, value: string, run: (db: Transaction) => Promise<T>) =>
    prisma.$transaction(async (db) => {
      await db.$executeRaw`select set_config(${name}, ${value}, true)`;
      return run(db);
    }, options);

  return {
    accounts: prisma as AccountDb,
    accountsTransaction: <T>(run: (db: AccountDb) => Promise<T>) =>
      prisma.$transaction((db) => run(db), options),
    /** Sees and changes rows of this organization only. */
    forOrganization: <T>(organizationId: string, run: (db: TenantDb) => Promise<T>) =>
      scoped('app.org_id', organizationId, run),
    /** Reads this person's own memberships and organizations. */
    forUser: <T>(
      userId: string,
      run: (db: Pick<TenantDb, 'membership' | 'organization'>) => Promise<T>,
    ) => scoped('app.user_id', userId, run),
    /** Reads the one invitation with this token hash. */
    forInvitation: <T>(
      tokenHash: Uint8Array,
      run: (db: Pick<TenantDb, 'invitation'>) => Promise<T>,
    ) => scoped('app.invitation_hash', Buffer.from(tokenHash).toString('hex'), run),
    /** Lists, suspends and restores organizations. Sees nothing inside them. */
    forPlatform: <T>(run: (db: Pick<TenantDb, 'organization'>) => Promise<T>) =>
      scoped('app.platform', 'on', run),
    close: () => prisma.$disconnect(),
  };
}

export type Database = ReturnType<typeof createDatabase>;
