import { randomBytes, randomUUID } from 'node:crypto';
import type { Role } from '@sentineldesk/contracts';
import type { Database, TenantDb } from '@sentineldesk/database';
import { hashPassword } from '../modules/auth/passwords';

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
  },
  {
    name: 'Norrvik Labs (sample)',
    slug: 'norrvik-labs',
    people: [
      { name: 'Elsa Norberg', email: 'elsa@norrvik.example', role: 'admin' },
      { ...jun, role: 'manager' },
      { name: 'Omar Haddad', email: 'omar@norrvik.example', role: 'member' },
    ],
  },
];

export interface NewLogin {
  email: string;
  password: string;
}
export interface SeedResult {
  organization: string;
  created: boolean;
  logins: NewLogin[];
}

/** Adds one sample organization, all of it or nothing. Does nothing when it is already there. */
export async function seedOrganization(
  db: Database,
  { name, slug, people }: SampleOrganization,
): Promise<SeedResult> {
  const existing = await db.forPlatform((t) => t.organization.findUnique({ where: { slug } }));
  if (existing) return { organization: name, created: false, logins: [] };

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
  return { organization: name, created: true, logins };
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
