import type { BodyOf, ResponseOf, System, systems } from '@sentineldesk/contracts';
import type { System as SystemRow } from '@sentineldesk/database';
import { AppError, conflict, invalid, notAllowed, notFound, stale } from '../../core/errors';
import { can } from '../../core/permissions';
import { type Context, currentCaller, holdAccess } from '../projects/access';
import type { Changes } from '../teams/people';

/** Few enough to send as one list. */
const mostSystems = 500;

const present = ({ id, name, kind, environment, version }: SystemRow): System => ({
  id,
  name,
  kind,
  environment,
  version,
});

async function requireManager(c: Context) {
  await holdAccess(c);
  if (!can((await currentCaller(c)).role, 'system.manage')) throw notAllowed();
}

export async function listSystems(c: Context): Promise<ResponseOf<typeof systems.list>> {
  const rows = await c.tenant.system.findMany({
    where: { organizationId: c.organization.id },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  });
  return { systems: rows.map(present) };
}

/**
 * People choose a system by its name, so two must not look the same. The same name in another
 * environment is fine: "Reports API" is often in production and in test.
 */
async function refuseSameName(
  c: Context,
  wanted: Pick<SystemRow, 'name' | 'environment'>,
  except?: string,
) {
  const plain = (text: string) => text.normalize('NFKC').toLocaleLowerCase('en');
  // Two people who add the same system at the same moment wait for each other.
  await c.tenant.$queryRaw`
    select id from organization where id = ${c.organization.id}::uuid for no key update`;
  const rows = await c.tenant.system.findMany({
    where: { organizationId: c.organization.id, environment: wanted.environment },
    select: { id: true, name: true },
  });
  if (rows.some(({ id, name }) => id !== except && plain(name) === plain(wanted.name))) {
    const message = 'There is already a system with this name in this environment.';
    throw new AppError(409, 'NAME_TAKEN', message, { name: message });
  }
}

export async function createSystem(
  c: Context,
  body: BodyOf<typeof systems.create>,
): Promise<System> {
  await requireManager(c);
  const organizationId = c.organization.id;
  if ((await c.tenant.system.count({ where: { organizationId } })) >= mostSystems)
    throw conflict('TOO_MANY_SYSTEMS', `An organization can have ${mostSystems} systems.`);
  await refuseSameName(c, body);
  const system = await c.tenant.system.create({ data: { ...body, organizationId } });
  await c.audit({
    action: 'system.created',
    recordType: 'system',
    recordId: system.id,
    changes: {
      name: { from: null, to: body.name },
      kind: { from: null, to: body.kind },
      environment: { from: null, to: body.environment },
    },
  });
  return present(system);
}

export async function updateSystem(
  c: Context,
  id: string,
  { version, ...wanted }: BodyOf<typeof systems.update>,
): Promise<System> {
  await requireManager(c);
  const organizationId = c.organization.id;
  await c.tenant.$queryRaw`
    select id from system
    where organization_id = ${organizationId}::uuid and id = ${id}::uuid for update`;
  const before = await c.tenant.system.findFirst({ where: { organizationId, id } });
  if (!before) throw notFound();
  if (before.version !== version) throw stale();
  const changes: Changes = {};
  for (const field of ['name', 'kind', 'environment'] as const) {
    const to = wanted[field];
    if (to !== undefined && to !== before[field]) changes[field] = { from: before[field], to };
  }
  if (!Object.keys(changes).length) return present(before);
  if (changes.name || changes.environment) await refuseSameName(c, { ...before, ...wanted }, id);
  const after = await c.tenant.system.update({
    where: { organizationId_id: { organizationId, id } },
    data: { ...wanted, version: { increment: 1 } },
  });
  await c.audit({ action: 'system.updated', recordType: 'system', recordId: id, changes });
  return present(after);
}

/** For the assessments module. The same answer for every id that cannot be used. */
export async function findSystems(c: Context, field: string, ids: string[]) {
  const rows = await c.tenant.system.findMany({
    where: { organizationId: c.organization.id, id: { in: ids } },
  });
  if (rows.length !== new Set(ids).size)
    throw invalid('Check the highlighted fields.', {
      [field]: 'Choose systems of this organization.',
    });
  return rows;
}
