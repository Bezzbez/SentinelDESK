import type { Leaving } from '@sentineldesk/contracts';
import type { Mail } from '../../core/mail';
import { conflict, notFound } from '../../core/errors';
import { isOpen } from '../links/access';
import { type Caller, currentCaller, visibleTo } from '../projects/access';
import { replaced } from '../teams/people';
import * as repo from './repository';
import { revokeSentBy } from './revoke-invitation';
import { isLastAdmin, lockActive, needsAnAdmin, type OrganizationContext } from './service';

const most = 20;

/**
 * Work that would be left without anyone. Projects that ended cannot be changed, so what is in
 * them does not count. Names only what the person can see.
 */
async function whatIsLeft(c: OrganizationContext, me: Caller): Promise<Leaving> {
  const organizationId = c.organization.id;
  const led = { organizationId, status: 'active', leadId: me.id } as const;
  const owned = {
    organizationId,
    ownerId: me.id,
    status: { not: 'done' },
    project: { status: 'active' },
  } as const;
  const seesProject = visibleTo(me);
  const seen = {
    projects: { AND: [led, seesProject] },
    tasks: { AND: [owned, { project: seesProject }] },
    // An owner always sees their finding.
    findings: { organizationId, ownerId: me.id, ...isOpen },
  };
  const { tenant } = c;
  const projects = await tenant.project.findMany({
    where: seen.projects,
    select: { slug: true, name: true },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    take: most,
  });
  const tasks = await tenant.task.findMany({
    where: seen.tasks,
    select: { id: true, title: true },
    orderBy: [{ endsOn: 'asc' }, { id: 'asc' }],
    take: most,
  });
  const findings = await tenant.finding.findMany({
    where: seen.findings,
    select: { number: true, title: true },
    orderBy: { number: 'asc' },
    take: most,
  });
  const visible =
    (await tenant.project.count({ where: seen.projects })) +
    (await tenant.task.count({ where: seen.tasks }));
  const all =
    (await tenant.project.count({ where: led })) + (await tenant.task.count({ where: owned }));
  const open = await tenant.finding.count({ where: seen.findings });
  return {
    lastAdmin: await isLastAdmin(c, me),
    projects,
    tasks,
    findings,
    more: visible + open - projects.length - tasks.length - findings.length,
    hidden: all > visible,
  };
}

/** What keeps the caller from leaving now, so the page can say it before they try. */
export const readLeaving = async (c: OrganizationContext) => whatIsLeft(c, await currentCaller(c));

const list = new Intl.ListFormat('en-GB');

function handOverFirst({ projects, tasks, findings, more, hidden }: Leaving) {
  const names = [
    ...projects.map(({ name }) => `the project “${name}”`),
    ...tasks.map(({ title }) => `the task “${title}”`),
    ...findings.map(({ number, title }) => `SD-${number} “${title}”`),
  ];
  const shown = names.slice(0, 5);
  const others = names.length - shown.length + more;
  return conflict(
    'HAND_OVER_FIRST',
    [
      names.length &&
        `Your work needs a new owner first: ${list.format([...shown, ...(others ? [`${others} more`] : [])])}.`,
      hidden && 'You also own work that you can no longer see. An admin can give it to someone.',
    ]
      .filter(Boolean)
      .join(' '),
  );
}

const leftMail = (to: string, organization: string, webOrigin: string): Mail => ({
  to,
  subject: `You left ${organization}`,
  text: [
    `You left ${organization} on SentinelDesk and no longer have access to it.`,
    '',
    'To come back, ask one of its admins for a new invitation.',
    '',
    `If it was not you, choose a new password now: ${webOrigin}/reset`,
    '',
  ].join('\n'),
});

/**
 * Whoever changes work, roles or teams waits for the organization's lock, so nobody can give this
 * person something new, and no other admin can leave, before this is saved.
 */
export async function leave(c: OrganizationContext): Promise<void> {
  await lockActive(c);
  const organizationId = c.organization.id;
  const me = await repo.findMember(c.tenant, organizationId, c.membership.id);
  if (me?.status !== 'active') throw notFound();
  const left = await whatIsLeft(c, me);
  if (left.lastAdmin) throw needsAnAdmin();
  if (left.projects.length || left.tasks.length || left.findings.length || left.hidden)
    throw handOverFirst(left);

  const { teams, projects, assessments } = await repo.takeOutOfEverything(
    c.tenant,
    organizationId,
    me.id,
  );
  await repo.updateMember(c.tenant, organizationId, me.id, {
    status: 'suspended',
    leftAt: new Date(),
  });
  const changes = { teams, projects, assessments };
  await c.audit({
    action: 'member.left',
    recordType: 'member',
    recordId: me.id,
    changes: Object.fromEntries(
      Object.entries(changes).flatMap(([field, from]) =>
        from.length ? [[field, replaced(from, [])]] : [],
      ),
    ),
  });
  await revokeSentBy(c, organizationId, me.id);
  // Their session stays: it also belongs to their other organizations.
  const { email } = c.session.user;
  c.after(() => c.mail(leftMail(email, c.organization.name, c.config.WEB_ORIGIN)));
}
