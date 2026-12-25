import { searchPause } from '@sentineldesk/contracts';
import pg from 'pg';
import { RateLimiterPostgres, RateLimiterRes } from 'rate-limiter-flexible';
import { tooMany } from './errors';

const minute = 60;
const hour = 60 * minute;
/** docs/architecture.md, "Rate limits". points per duration in seconds. */
const rules = {
  signInAccountIp: { points: 5, duration: 15 * minute },
  signInIp: { points: 50, duration: 15 * minute },
  /** Wrong passwords for one account from everywhere. Never blocks: it warns the owner. */
  signInAccount: { points: 30, duration: 24 * hour },
  code: { points: 5, duration: 15 * minute },
  /** Only wrong codes count. A new password clears both, so the owner always has a way back. */
  codeDay: { points: 20, duration: 24 * hour },
  password: { points: 5, duration: 15 * minute },
  recoveryCodes: { points: 5, duration: hour },
  resetAccountIp: { points: 3, duration: hour },
  resetAccount: { points: 10, duration: hour },
  resetIp: { points: 20, duration: hour },
  /** The link that lets someone add their first authenticator app. */
  setupLinkAccountIp: { points: 3, duration: hour },
  setupLinkAccount: { points: 10, duration: hour },
  /** Links to addresses that somebody typed: this must not become a way to send mail to strangers. */
  newEmail: { points: 5, duration: hour },
  tokenIp: { points: 30, duration: 15 * minute },
  inviteOrganization: { points: 50, duration: 24 * hour },
  /** Faults that browsers report by themselves. */
  problemIp: { points: 20, duration: hour },
  /** Files hold whole lists and take the most work. */
  file: { points: 20, duration: hour },
  /**
   * One answer looks through every list. The interface waits a quarter of a second after each key
   * (searchPause), so nobody can type faster than this.
   */
  search: { points: (60 * 1000) / searchPause, duration: minute },
  write: { points: 120, duration: minute },
  read: { points: 600, duration: minute },
} as const;
export type LimitName = keyof typeof rules;

export function createLimits(databaseUrl: string, onError: (error: Error) => void = () => {}) {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 5 });
  // Without a listener, a database restart would stop the whole API.
  pool.on('error', onError);
  const limiters = Object.fromEntries(
    Object.entries(rules).map(([name, rule]) => [
      name,
      new RateLimiterPostgres({
        storeClient: pool,
        storeType: 'pool',
        tableName: 'rate_limit',
        tableCreated: true,
        keyPrefix: name,
        ...rule,
      }),
    ]),
  ) as unknown as Record<LimitName, RateLimiterPostgres>;

  return {
    /** Uses one point and returns how many are left, or answers 429 when there were none. */
    async use(name: LimitName, key: string): Promise<number> {
      try {
        return (await limiters[name].consume(key)).remainingPoints;
      } catch (error) {
        if (error instanceof RateLimiterRes) throw tooMany();
        throw error;
      }
    },
    /** Returns the point that a successful try used. */
    giveBack: async (name: LimitName, key: string) => void (await limiters[name].reward(key)),
    /** Forgets failures after a success. */
    clear: async (name: LimitName, key: string) => void (await limiters[name].delete(key)),
    close: () => pool.end(),
  };
}
export type Limits = ReturnType<typeof createLimits>;
