import { randomUUID } from 'node:crypto';
import { fileHeaders, Slug, Token } from '@sentineldesk/contracts';
import { Prisma, saveAuditEvent, saveSecurityEvent, type TenantDb } from '@sentineldesk/database';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { ZodError, type ZodType } from 'zod';
import { networkOf } from './address';
import type { CsvFile } from './csv';
import { AppError, invalid, notAllowed, notFound, signedOut, tooMany } from './errors';
import { can } from './permissions';
import type { Access, AuditEntry, Base, CurrentSession, Deps, Route } from './route';
import { findSession } from './sessions';

export const cookieName = '__Host-session';
const proofName = '__Host-email-proof';
const invitationName = '__Host-invitation';
const cookie = (name: string, value: string, maxAge: number) =>
  `${name}=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;

const readCookie = (req: Request, name: string) =>
  req.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`))
    ?.slice(name.length + 1);

/** All of these must hold before anything can change. See docs/architecture.md, "CSRF". */
function checkOrigin(req: Request, webOrigin: string) {
  const ok =
    req.headers.origin === webOrigin &&
    req.headers['x-sentineldesk'] === '1' &&
    /^application\/json(;|$)/i.test(req.headers['content-type'] ?? '');
  if (!ok) throw new AppError(403, 'WRONG_ORIGIN', 'This request did not come from SentinelDesk.');
}

function parse(schema: ZodType | undefined, value: unknown) {
  if (schema) return schema.parse(value ?? {});
  if (value && typeof value === 'object' && Object.keys(value).length)
    throw invalid('This request has fields we do not expect.');
  return undefined;
}

/** Messages can hold addresses or query values, so only the kind and place of an error are logged. */
export function describeError(error: unknown) {
  if (!(error instanceof Error)) return { name: typeof error };
  const { code } = error as { code?: unknown };
  return {
    name: error.name,
    ...(typeof code === 'string' && { code }),
    at: (error.stack ?? '')
      .split('\n')
      .filter((line) => /^\s+at /.test(line))
      .slice(0, 12)
      .map((line) => line.trim()),
  };
}

function toAppError(error: unknown): AppError | null {
  if (error instanceof AppError) return error;
  if (error instanceof ZodError) {
    // A map, because a path can hold a name that every object has, such as `constructor`.
    const fields = new Map<string, string>();
    for (const { path, message } of error.issues) {
      const name = path.join('.') || 'request';
      if (!fields.has(name)) fields.set(name, message);
    }
    return invalid('Check the highlighted fields.', Object.fromEntries(fields));
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
    return new AppError(409, 'ALREADY_EXISTS', 'That already exists.');
  const status = (error as { type?: string; status?: number } | null)?.status;
  if (status === 413) return new AppError(413, 'TOO_LARGE', 'That is too large.');
  if (status === 400) return invalid('We could not read that request.');
  return null;
}

/** Lets each person have only so many requests open, so that one cannot use up the API for all. */
function createTurnstile(most: number, message?: string) {
  const open = new Map<string, number>();
  return (key: string, res: Response) => {
    const count = open.get(key) ?? 0;
    if (count >= most) throw tooMany(message);
    open.set(key, count + 1);
    res.once('close', () => {
      const left = open.get(key)! - 1;
      if (left) open.set(key, left);
      else open.delete(key);
    });
  };
}
const createTurnstiles = () => ({
  enter: createTurnstile(20),
  /** Each holds a finished file in memory until the browser has it. */
  enterForFile: createTurnstile(
    1,
    'Another file is still on its way to you. Wait for it, then try again.',
  ),
});
type Turnstiles = ReturnType<typeof createTurnstiles>;

export function createApp(deps: Deps, routes: Route[]) {
  const turnstiles = createTurnstiles();
  const app = express();
  app.disable('x-powered-by');
  // The API is only reachable through the web app's proxy on the same machine.
  app.set('trust proxy', 'loopback');
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
      },
    }),
  );

  app.use((req, res, next) => {
    const started = performance.now();
    res.locals.requestId = randomUUID();
    res.setHeader('X-Request-Id', res.locals.requestId);
    res.setHeader('Cache-Control', 'no-store');
    res.on('finish', () => {
      // An allowlist: no bodies, cookies, tokens, addresses or query strings.
      deps.log.info(
        {
          requestId: res.locals.requestId,
          userId: res.locals.userId,
          organizationId: res.locals.organizationId,
          method: req.method,
          route: res.locals.route ?? 'none',
          status: res.statusCode,
          code: res.locals.code,
          ms: Math.round(performance.now() - started),
        },
        'request',
      );
    });
    next();
  });

  const json = express.json({ limit: '100kb', strict: true });
  for (const { endpoint, access, run } of routes) {
    if (!access) throw new Error(`${endpoint.method} ${endpoint.path} has no access rule.`);
    if (typeof access === 'object' && !endpoint.path.startsWith('/orgs/:org'))
      throw new Error(`${endpoint.path} needs :org to use an organization permission.`);
    if (endpoint.file && (endpoint.method !== 'POST' || typeof access !== 'object'))
      throw new Error(`${endpoint.path} gives a file, so it must be a POST in an organization.`);
    const method = endpoint.method.toLowerCase() as 'get' | 'post' | 'patch' | 'delete';
    app[method](
      `/api/v1${endpoint.path}`,
      (_req, res, next) => {
        res.locals.route = `${endpoint.method} ${endpoint.path}`;
        next();
      },
      json,
      (req, res) => handle(deps, turnstiles, { endpoint, access, run }, req, res),
    );
  }

  app.use(() => {
    throw notFound();
  });
  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const known = toAppError(error);
    if (!known)
      deps.log.error(
        { requestId: res.locals.requestId, error: describeError(error) },
        'unexpected error',
      );
    const { status, code, message, fields } =
      known ?? new AppError(500, 'UNEXPECTED', 'Something went wrong on our side.');
    res.locals.code = code;
    res.status(status).json({
      error: { code, message, ...(fields && { fields }), requestId: res.locals.requestId },
    });
  });
  return app;
}

async function handle(
  deps: Deps,
  { enter, enterForFile }: Turnstiles,
  route: Route,
  req: Request,
  res: Response,
) {
  const { endpoint, access } = route;
  const { db, limits, log } = deps;
  const requestId: string = res.locals.requestId;
  const ip = req.ip ?? '';
  const network = networkOf(ip);
  const writes = endpoint.method !== 'GET';
  if (writes) checkOrigin(req, deps.config.WEB_ORIGIN);

  // 1 and 2. Session and account.
  const token = readCookie(req, cookieName);
  const session = token ? await findSession(db.accounts, token, endpoint) : null;
  if (session) res.locals.userId = session.user.id;
  // Until the code is entered this may be someone else, who must not use up the owner's requests.
  const who =
    session?.stage === 'full'
      ? session.user.id
      : session
        ? `session:${session.id}`
        : `ip:${network}`;
  // Not for visitors: a whole office can share one address.
  if (session) enter(who, res);
  await limits.use(writes ? 'write' : 'read', who);
  if (access !== 'public') requireSession(session, access);
  if (endpoint.file) {
    enterForFile(who, res);
    await limits.use('file', who);
  }

  const attempt = (task: () => Promise<void>) =>
    task().catch((error: unknown) =>
      log.error({ requestId, error: describeError(error) }, 'follow-up failed'),
    );
  const afterwards: (() => Promise<void>)[] = [];
  const base = (): Base<unknown> & { session: CurrentSession | null } => ({
    ...deps,
    session,
    params: parse(endpoint.params, req.params) as never,
    query: parse(endpoint.query, req.query) as never,
    body: parse(endpoint.body, req.body) as never,
    requestId,
    ip,
    network,
    userAgent: req.headers['user-agent'] ?? '',
    security: async (kind, userId) => {
      await db.accountsTransaction((accounts) =>
        saveSecurityEvent(accounts, { kind, userId: userId ?? null, ip, requestId }),
      );
    },
    after: (task) => afterwards.push(task),
    warn: (task) => res.once('finish', () => void attempt(task)),
    setSession: (value) => res.append('Set-Cookie', cookie(cookieName, value, 24 * 60 * 60)),
    clearSession: () => res.append('Set-Cookie', cookie(cookieName, '', 0)),
    emailProof: readCookie(req, proofName) || null,
    // The database decides how long it works. This only keeps the browser tidy.
    setEmailProof: (value) => res.append('Set-Cookie', cookie(proofName, value, 10 * 60)),
    clearEmailProof: () => res.append('Set-Cookie', cookie(proofName, '', 0)),
    keptInvitation: Token.safeParse(readCookie(req, invitationName)).data ?? null,
    keepInvitation: (value) => res.append('Set-Cookie', cookie(invitationName, value, 30 * 60)),
    forgetInvitation: () => res.append('Set-Cookie', cookie(invitationName, '', 0)),
  });

  const result =
    typeof access === 'object'
      ? await inOrganization(deps, route, access, session!, req, res, base)
      : await route.run(base() as never);

  // Parsing the answer drops nothing silently: an unexpected field is an error, not a leak.
  if (endpoint.file) sendFile(res, result as CsvFile);
  else if (endpoint.response) res.status(200).json(endpoint.response.parse(result));
  else res.status(204).end();

  for (const task of afterwards) await attempt(task);
}

function sendFile(res: Response, { name, body, rows, cut }: CsvFile) {
  res
    .status(200)
    .set({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${name}"`,
      'Content-Length': String(body.length),
      [fileHeaders.rows]: String(rows),
      ...(cut && { [fileHeaders.cut]: 'yes' }),
    })
    .end(body);
}

function requireSession(session: CurrentSession | null, access: Access) {
  if (!session) throw signedOut();
  if (access === 'any-stage') return;
  if (session.stage !== 'full')
    throw new AppError(401, 'FINISH_SIGN_IN', 'Finish signing in to continue.');
  // Hidden rather than refused: outsiders need not learn that these routes exist.
  if (access === 'platform' && !session.user.isPlatformAdmin) throw notFound();
}

async function inOrganization(
  { db }: Deps,
  route: Route,
  access: { organization: Parameters<typeof can>[1] },
  session: CurrentSession,
  req: Request,
  res: Response,
  base: () => Base<unknown>,
) {
  // 3. Membership. Read as the person, so other organizations are not even visible.
  const { success, data: slug } = Slug.safeParse(req.params.org);
  if (!success) throw notFound();
  const membership = await db.forUser(session.user.id, (own) =>
    own.membership.findFirst({
      where: {
        userId: session.user.id,
        status: 'active',
        organization: { slug, status: 'active' },
      },
      include: { organization: true },
    }),
  );
  if (!membership) throw notFound();
  const { organization } = membership;
  res.locals.organizationId = organization.id;

  // 5. Role. Step 4 (is the record visible?) and step 6 (rules) belong to the service.
  if (!can(membership.role, access.organization)) throw notAllowed();
  const shared = base();

  const save = (tenant: TenantDb, entry: AuditEntry) =>
    saveAuditEvent(tenant, {
      organizationId: organization.id,
      actorId: membership.id,
      actorName: session.user.name,
      action: entry.action,
      recordType: entry.recordType,
      recordId: entry.recordId,
      changes: (entry.changes ?? {}) as Prisma.InputJsonObject,
      reason: entry.reason ?? null,
      requestId: shared.requestId,
    });
  const run = (tenant: TenantDb, audit: (entry: AuditEntry) => Promise<unknown>) =>
    route.run({
      ...shared,
      session,
      tenant,
      organization: { id: organization.id, slug: organization.slug, name: organization.name },
      membership: { id: membership.id, role: membership.role },
      audit,
    } as never);
  if (!route.endpoint.file)
    return db.forOrganization(organization.id, (tenant) =>
      run(tenant, (entry) => save(tenant, entry)),
    );

  const entries: AuditEntry[] = [];
  const file = await db.snapshotOf(organization.id, (tenant) =>
    run(tenant, async (entry) => entries.push(entry)),
  );
  if (entries.length)
    await db.forOrganization(organization.id, async (tenant) => {
      for (const entry of entries) await save(tenant, entry);
    });
  return file;
}
