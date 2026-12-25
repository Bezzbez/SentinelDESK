import type {
  BodyOf,
  Endpoint,
  ParamsOf,
  QueryOf,
  ResponseOf,
  Role,
  SessionStage,
} from '@sentineldesk/contracts';
import type { Database, TenantDb } from '@sentineldesk/database';
import type { Logger } from 'pino';
import type { Config } from './config';
import type { CsvFile } from './csv';
import type { Limits } from './limits';
import type { SendMail } from './mail';
import type { Permission } from './permissions';

export interface Deps {
  config: Config;
  db: Database;
  limits: Limits;
  mail: SendMail;
  log: Logger;
}

export interface CurrentSession {
  id: string;
  stage: SessionStage;
  /** At the setup step: this browser showed that it can read the account's email. */
  emailProven: boolean;
  user: { id: string; name: string; email: string; isPlatformAdmin: boolean };
}

export interface AuditEntry {
  action: string;
  recordType: string;
  recordId: string;
  changes?: Record<string, unknown>;
  reason?: string;
}

/** What every handler gets. */
export interface Base<E> extends Deps {
  params: ParamsOf<E>;
  query: QueryOf<E>;
  body: BodyOf<E>;
  requestId: string;
  ip: string;
  /** The part of the address that rate limits count by. */
  network: string;
  userAgent: string;
  /** Records an account event at once, even if the request then fails. */
  security: (kind: string, userId?: string) => Promise<void>;
  /** Runs after the change is saved. Used for email. */
  after: (task: () => Promise<void>) => void;
  /** Runs after the answer, also when the request is refused. Used for warnings. */
  warn: (task: () => Promise<void>) => void;
  setSession: (token: string) => void;
  clearSession: () => void;
  /** What this browser holds from a link it used just before signing in. */
  emailProof: string | null;
  setEmailProof: (token: string) => void;
  clearEmailProof: () => void;
  /** The token of the invitation this browser keeps while its owner signs in. */
  keptInvitation: string | null;
  keepInvitation: (token: string) => void;
  forgetInvitation: () => void;
}
export interface WithSession<E> extends Base<E> {
  session: CurrentSession;
}
/**
 * Everything here happens in one transaction limited to one organization. For a file it can only
 * read, all of it from one moment. The events of `audit` are then saved before the file is sent.
 */
export interface InOrganization<E> extends WithSession<E> {
  tenant: TenantDb;
  organization: { id: string; slug: string; name: string };
  membership: { id: string; role: Role };
  audit: (entry: AuditEntry) => Promise<void>;
}

/**
 * public: anyone. Also gets the session if there is one.
 * any-stage: signed in with a password; the code may still be missing.
 * session: fully signed in.
 * platform: fully signed in as a platform admin.
 * { organization }: a member of :org whose role has the permission.
 */
export type Access = 'public' | 'any-stage' | 'session' | 'platform' | { organization: Permission };

type Context<E, A extends Access> = A extends 'public'
  ? Base<E> & { session: CurrentSession | null }
  : A extends { organization: Permission }
    ? InOrganization<E>
    : WithSession<E>;

type Result<E> = E extends { file: 'csv' }
  ? CsvFile
  : E extends { response: unknown }
    ? ResponseOf<E>
    : void;

export interface Route {
  endpoint: Endpoint;
  access: Access;
  run: (context: never) => Promise<unknown>;
}

export const route = <E extends Endpoint, A extends Access>(
  endpoint: E,
  access: A,
  run: (context: Context<E, A>) => Promise<Result<E>>,
): Route => ({ endpoint, access, run: run as Route['run'] });
