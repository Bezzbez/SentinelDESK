import { randomBytes, randomUUID } from 'node:crypto';
import type { Role } from '@sentineldesk/contracts';
import type { Database, TenantDb } from '@sentineldesk/database';
import { hashPassword } from '../modules/auth/passwords';
import { haldenWork, norrvikWork, peopleIn, seedWork, type SampleWork } from './sample-work';

interface SamplePerson {
  name: string;
  email: string;
  role: Role;
  suspended?: boolean;
}
interface SampleOrganization {
  name: string;
  slug: string;
  people: SamplePerson[];
  work: SampleWork;
}

const jun = { name: 'Jun Park', email: 'jun@halden.example' };

/** The people of design/prototype/data.js, and a second organization to try isolation by hand. */
export const sampleOrganizations: SampleOrganization[] = [
  {
    name: 'Halden Systems (sample)',
    slug: 'halden-systems',
    people: [
      { name: 'Mara Lindqvist', email: 'mara@halden.example', role: 'admin' },
      { name: 'Tomas Adeyemi', email: 'tomas@halden.example', role: 'manager' },
      { name: 'Ines Carvalho', email: 'ines@halden.example', role: 'manager' },
      { ...jun, role: 'member' },
      { name: 'Priya Nair', email: 'priya@halden.example', role: 'member' },
      { name: 'Leo Brandt', email: 'leo@halden.example', role: 'member' },
      { name: 'Sofia Reyes', email: 'sofia@halden.example', role: 'member', suspended: true },
    ],
    work: haldenWork,
  },
  {
    name: 'Norrvik Labs (sample)',
    slug: 'norrvik-labs',
    people: [
      { name: 'Elsa Norberg', email: 'elsa@norrvik.example', role: 'admin' },
      { ...jun, role: 'manager' },
      { name: 'Omar Haddad', email: 'omar@norrvik.example', role: 'member' },
    ],
    work: norrvikWork,
  },
];

export interface NewLogin {
  email: string;
  password: string;
}
export interface SeedResult {
  organization: string;
  created: boolean;
  /** Teams, projects and tasks were added. */
  workAdded: boolean;
  logins: NewLogin[];
}

/** Projects only when there are none, so that someone's own trials are never mixed up or changed. */
const addWork = (db: Database, id: string, work: SampleWork) =>
  db.forOrganization(id, async (tenant) => {
    if ((await tenant.project.count()) || (await tenant.team.count())) return false;
    const members = await tenant.membership.findMany({ include: { user: true } });
    const people = new Map(members.map((m) => [m.user.email.split('@')[0]!, m.id]));
    // Someone may have changed the people of an older sample.
    if (peopleIn(work).some((name) => !people.has(name))) return false;
    await seedWork(tenant, id, people, work);
    return true;
  });

/** Adds one sample organization, and its projects if it has none. Changes nothing that is there. */
export async function seedOrganization(
  db: Database,
  { name, slug, people, work }: SampleOrganization,
): Promise<SeedResult> {
  const existing = await db.forPlatform((t) => t.organization.findUnique({ where: { slug } }));
  if (existing)
    return {
      organization: name,
      created: false,
      workAdded: await addWork(db, existing.id, work),
      logins: [],
    };

  const accounts = await Promise.all(people.map((person) => prepareLogin(person)));
  const id = randomUUID();
  const logins = await db.forOrganization(id, async (tenant) => {
    await tenant.organization.create({ data: { id, name, slug, activatedAt: new Date() } });
    const added: NewLogin[] = [];
    for (const { person, password, passwordHash } of accounts) {
      const { userId, isNew } = await findOrCreateUser(tenant, person, passwordHash);
      const status = person.suspended ? 'suspended' : 'active';
      await tenant.membership.create({
        data: { organizationId: id, userId, role: person.role, status },
      });
      if (isNew) added.push({ email: person.email, password });
    }
    await tenant.auditEvent.create({
      data: {
        organizationId: id,
        actorName: 'SentinelDesk platform',
        action: 'organization.created',
        recordType: 'organization',
        recordId: id,
        changes: { name: { from: null, to: name }, slug: { from: null, to: slug } },
        reason: 'Sample data',
        requestId: 'command-line',
      },
    });
    return added;
  });
  return { organization: name, created: true, workAdded: await addWork(db, id, work), logins };
}

async function prepareLogin(person: SamplePerson) {
  const password = randomBytes(15).toString('base64url');
  return { person, password, passwordHash: await hashPassword(password) };
}

async function findOrCreateUser(tenant: TenantDb, person: SamplePerson, passwordHash: string) {
  const { name, email } = person;
  const existing = await tenant.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) return { userId: existing.id, isNew: false };
  const user = await tenant.user.create({ data: { name, email, passwordHash } });
  return { userId: user.id, isNew: true };
}
