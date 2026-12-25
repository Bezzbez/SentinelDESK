import { randomBytes, randomUUID } from 'node:crypto';
import type { Role, TaskStatus } from '@sentineldesk/contracts';
import { createDatabase } from '@sentineldesk/database';
import { pino } from 'pino';
import request from 'supertest';
import { createApp } from '../src/core/app';
import { loadConfig } from '../src/core/config';
import { fromDay, toDay } from '../src/core/dates';
import { createLimits } from '../src/core/limits';
import type { Mail } from '../src/core/mail';
import { startSession } from '../src/core/sessions';
import { routes } from '../src/routes';

type Method = 'get' | 'post' | 'patch' | 'delete';
const cookieOf = (token: string) => `__Host-session=${token}`;
const randomIp = () => `10.${[...randomBytes(3)].join('.')}`;

/** Acts like one browser: keeps its cookies, sends the headers the web app sends. */
export class Client {
  /** The session's. */
  cookie = '';
  others = new Map<string, string>();
  ip = randomIp();
  constructor(private readonly app: ReturnType<typeof createApp>) {}

  async call(
    method: Method | Uppercase<Method>,
    path: string,
    body?: object,
    headers: Record<string, string> = {},
  ) {
    const verb = method.toLowerCase() as Method;
    let req = request(this.app)[verb](`/api/v1${path}`).set('X-Forwarded-For', this.ip);
    const cookies = [...this.others].map(([name, value]) => `${name}=${value}`);
    if (this.cookie) cookies.push(this.cookie);
    if (cookies.length) req = req.set('Cookie', cookies.join('; '));
    if (verb !== 'get')
      req = req.set({
        Origin: 'http://localhost:3000',
        'X-SentinelDesk': '1',
        'Content-Type': 'application/json',
      });
    const res = await req.set(headers).send(body);
    for (const line of ([] as string[]).concat(res.headers['set-cookie'] ?? [])) {
      const cookie = line.split(';')[0]!;
      const [name, value] = cookie.split('=') as [string, string];
      if (name === '__Host-session') this.cookie = value ? cookie : '';
      else if (value) this.others.set(name, value);
      else this.others.delete(name);
    }
    return res;
  }
}

export interface Org {
  id: string;
  slug: string;
  name: string;
}

export function createHarness() {
  const config = loadConfig({
    ...process.env,
    NODE_ENV: 'test',
    WEB_ORIGIN: 'http://localhost:3000',
  });
  const db = createDatabase(config.DATABASE_URL, { secretKey: config.SECRET_KEY });
  /** For what only the owner may do: making platform admins. */
  const ownerDb = createDatabase(process.env.DATABASE_OWNER_URL!, {
    secretKey: config.SECRET_KEY,
  });
  const limits = createLimits(config.DATABASE_URL);
  const outbox: Mail[] = [];
  const logs: string[] = [];
  const log = pino({ level: 'info' }, { write: (line: string) => void logs.push(line) });
  let mailError: Error | null = null;
  const mail = async (message: Mail) => {
    if (mailError) throw mailError;
    outbox.push(message);
  };
  const app = createApp({ config, db, limits, mail, log }, routes);

  const createOrg = async (): Promise<Org> => {
    const id = randomUUID();
    const slug = `org-${id.slice(0, 8)}`;
    const name = `Org ${id.slice(0, 8)}`;
    await db.forOrganization(id, (t) =>
      t.organization.create({ data: { id, slug, name, activatedAt: new Date() } }),
    );
    return { id, slug, name };
  };

  /** A person who is fully signed in, without going through the sign-in screens. */
  const createPerson = async (
    org?: Org,
    role: Role = 'member',
    data: { passwordHash?: string; isPlatformAdmin?: boolean } = {},
  ) => {
    const tag = randomUUID().slice(0, 8);
    const user = await (data.isPlatformAdmin ? ownerDb : db).accounts.user.create({
      data: { name: `Person ${tag}`, email: `${tag}@halden.example`, ...data },
    });
    const membership = org
      ? await db.forOrganization(org.id, (t) =>
          t.membership.create({ data: { organizationId: org.id, userId: user.id, role } }),
        )
      : null;
    const client = new Client(app);
    client.cookie = cookieOf(await startSession(db.accounts, user.id, 'full', 'Test browser'));
    return { user, client, membershipId: membership?.id ?? '' };
  };

  /** A project led by `lead`, who is its only member unless others are named. */
  const createProject = async (
    org: Org,
    lead: { membershipId: string },
    members: { membershipId: string }[] = [],
  ) => {
    const id = randomUUID();
    const ids = new Set([lead, ...members].map((person) => person.membershipId));
    return db.forOrganization(org.id, async (t) => {
      const project = await t.project.create({
        data: {
          id,
          organizationId: org.id,
          slug: `project-${id.slice(0, 8)}`,
          name: `Project ${id.slice(0, 8)}`,
          leadId: lead.membershipId,
        },
      });
      await t.projectMember.createMany({
        data: [...ids].map((membershipId) => ({
          organizationId: org.id,
          projectId: id,
          membershipId,
        })),
      });
      return project;
    });
  };

  /** Dates are days from today: a task with endsIn -1 is late. */
  const createTask = (
    org: Org,
    project: { id: string },
    owner: { membershipId: string },
    { startsIn = -7, endsIn = 7, status = 'todo' as TaskStatus, title = 'Sample task' } = {},
  ) => {
    const day = (offset: number) => fromDay(toDay(new Date(Date.now() + offset * 86_400_000)));
    return db.forOrganization(org.id, (t) =>
      t.task.create({
        data: {
          organizationId: org.id,
          projectId: project.id,
          title,
          ownerId: owner.membershipId,
          status,
          doneAt: status === 'done' ? new Date() : null,
          startsOn: day(startsIn),
          endsOn: day(endsIn),
        },
      }),
    );
  };

  return {
    app,
    createProject,
    createTask,
    db,
    ownerDb,
    limits,
    logs,
    outbox,
    config,
    createOrg,
    createPerson,
    newClient: () => new Client(app),
    /** Email goes out after the answer, so tests wait for it. */
    async waitForMail(to: string, count = 1): Promise<Mail> {
      for (let i = 0; i < 100; i++) {
        const found = outbox.filter((m) => m.to === to);
        if (found.length >= count) return found[count - 1]!;
        await new Promise((r) => setTimeout(r, 20));
      }
      throw new Error(`No email ${count} for ${to}`);
    },
    /** Makes sending fail, as when the mail server is down. */
    breakMail: (error: Error | null) => void (mailError = error),
    close: () => Promise.all([db.close(), ownerDb.close(), limits.close()]),
  };
}
