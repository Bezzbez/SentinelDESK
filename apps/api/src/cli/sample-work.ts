import type { TaskStatus } from '@sentineldesk/contracts';
import type { TenantDb } from '@sentineldesk/database';
import { fromDay, todayIn } from '../core/dates';
import {
  haldenAssessments,
  norrvikAssessments,
  peopleInAssessments,
  type SampleAssessment,
  seedAssessments,
} from './sample-findings';

/** Title, owner, first and last day counted from the day of seeding, status. */
type SampleTask = [title: string, owner: string, starts: number, ends: number, status: TaskStatus];
interface SampleProject {
  name: string;
  slug: string;
  summary: string;
  lead: string;
  members?: string[];
  teams?: string[];
  tasks: SampleTask[];
}
export interface SampleWork {
  teams: Record<string, string[]>;
  projects: SampleProject[];
  assessments: SampleAssessment[];
}

/** The projects of design/prototype/data.js. People are named by the first part of their email. */
export const haldenWork: SampleWork = {
  teams: {
    Product: ['tomas', 'leo'],
    Engineering: ['tomas', 'jun', 'priya'],
    Security: ['ines'],
  },
  projects: [
    {
      name: 'Customer portal 2.4',
      slug: 'customer-portal-2-4',
      summary: 'Account pages, billing history and faster search',
      lead: 'tomas',
      teams: ['Product', 'Engineering'],
      tasks: [
        ['Account overview page', 'leo', -23, -13, 'done'],
        ['Billing history API', 'jun', -17, -3, 'done'],
        ['Escape profile fields', 'priya', -3, 12, 'in_progress'],
        ['Revoke old sessions', 'jun', -4, 5, 'in_review'],
        ['Search index rebuild', 'priya', -8, 15, 'in_progress'],
        ['Release checklist', 'tomas', 18, 29, 'todo'],
      ],
    },
    {
      name: 'Tenant isolation',
      slug: 'tenant-isolation',
      summary: 'Every query scoped to one organization',
      lead: 'ines',
      members: ['jun', 'priya'],
      teams: ['Security'],
      tasks: [
        ['Map unscoped queries', 'jun', -22, -10, 'done'],
        ['Scope the Reports API', 'priya', -14, -2, 'in_progress'],
        ['Cross-tenant test suite', 'jun', -3, 22, 'in_progress'],
        ['Independent retest', 'ines', 25, 36, 'todo'],
      ],
    },
    {
      name: 'Mobile refresh',
      slug: 'mobile-refresh',
      summary: 'Phone layouts for tasks and approvals',
      lead: 'leo',
      members: ['jun'],
      teams: ['Product'],
      tasks: [
        ['Navigation study', 'leo', -15, -6, 'done'],
        ['Task list on phones', 'leo', -6, 19, 'in_review'],
        ['Offline drafts', 'jun', 20, 48, 'todo'],
      ],
    },
    {
      name: 'Audit trail export',
      slug: 'audit-trail-export',
      summary: 'Signed monthly exports for compliance',
      lead: 'mara',
      members: ['priya', 'jun', 'leo'],
      tasks: [
        ['Export format', 'priya', -10, -1, 'done'],
        ['Signing service', 'jun', 4, 27, 'todo'],
        ['Admin export screen', 'leo', 21, 42, 'todo'],
      ],
    },
    {
      name: 'Evidence storage',
      slug: 'evidence-storage',
      summary: 'Access-controlled files for security findings',
      lead: 'ines',
      members: ['priya', 'jun'],
      teams: ['Security'],
      tasks: [
        ['Storage threat model', 'ines', -20, -7, 'done'],
        ['File type checks', 'priya', -9, -1, 'in_review'],
        ['Download permissions', 'jun', 11, 32, 'todo'],
        ['Retention rules', 'mara', 32, 57, 'todo'],
      ],
    },
    {
      name: 'Team onboarding',
      slug: 'team-onboarding',
      summary: 'Invitations, first steps and role guides',
      lead: 'tomas',
      members: ['priya'],
      teams: ['Product'],
      tasks: [
        ['Invitation emails', 'priya', -16, -5, 'done'],
        ['Sign-in email limits', 'priya', -2, 15, 'in_progress'],
        ['First-week checklist', 'leo', -7, 13, 'in_progress'],
        ['Role guides', 'tomas', 14, 34, 'todo'],
      ],
    },
  ],
  assessments: haldenAssessments,
};

export const norrvikWork: SampleWork = {
  teams: { Lab: ['elsa', 'omar'] },
  projects: [
    {
      name: 'Sensor firmware',
      slug: 'sensor-firmware',
      summary: 'A second organization, to see that nothing is shared',
      lead: 'jun',
      teams: ['Lab'],
      tasks: [
        ['Signed updates', 'omar', -5, 9, 'in_progress'],
        ['Field test plan', 'elsa', 6, 20, 'todo'],
      ],
    },
  ],
  assessments: norrvikAssessments,
};

/** Everyone the sample mentions. */
export const peopleIn = ({ teams, projects, assessments }: SampleWork) => [
  ...Object.values(teams).flat(),
  ...peopleInAssessments(assessments),
  ...projects.flatMap((p) => [p.lead, ...(p.members ?? []), ...p.tasks.map(([, owner]) => owner)]),
];

/** Adds teams, projects, tasks, assessments and findings to an organization that has none. `people` maps names to members. */
export async function seedWork(
  tenant: TenantDb,
  organizationId: string,
  people: Map<string, string>,
  work: SampleWork,
) {
  const today = fromDay(todayIn('UTC')).getTime();
  const day = (offset: number) => new Date(today + offset * 86_400_000);
  const member = (name: string) => people.get(name)!;
  const add = (action: string, recordType: string, recordId: string, name: string) =>
    tenant.auditEvent.create({
      data: {
        organizationId,
        actorName: 'SentinelDesk platform',
        action,
        recordType,
        recordId,
        changes: { name: { from: null, to: name } },
        reason: 'Sample data',
        requestId: 'command-line',
      },
    });

  const teamIds = new Map<string, string>();
  for (const [name, members] of Object.entries(work.teams)) {
    const { id } = await tenant.team.create({ data: { organizationId, name } });
    teamIds.set(name, id);
    await tenant.teamMember.createMany({
      data: members.map((m) => ({ organizationId, teamId: id, membershipId: member(m) })),
    });
    await add('team.created', 'team', id, name);
  }

  for (const { name, slug, summary, lead, members = [], teams = [], tasks } of work.projects) {
    const { id: projectId } = await tenant.project.create({
      data: {
        organizationId,
        name,
        slug,
        summary,
        leadId: member(lead),
        endsOn: day(Math.max(...tasks.map(([, , , ends]) => ends))),
      },
    });
    await tenant.projectMember.createMany({
      data: [lead, ...members].map((m) => ({ organizationId, projectId, membershipId: member(m) })),
    });
    await tenant.projectTeam.createMany({
      data: teams.map((team) => ({ organizationId, projectId, teamId: teamIds.get(team)! })),
    });
    await add('project.created', 'project', projectId, name);
    for (const [title, owner, starts, ends, status] of tasks) {
      const task = await tenant.task.create({
        data: {
          organizationId,
          projectId,
          title,
          ownerId: member(owner),
          status,
          startsOn: day(starts),
          endsOn: day(ends),
          doneAt: status === 'done' ? day(ends) : null,
        },
      });
      await add('task.created', 'task', task.id, title);
    }
  }
  await seedAssessments(tenant, work.assessments, { organizationId, member, day, add });
}
