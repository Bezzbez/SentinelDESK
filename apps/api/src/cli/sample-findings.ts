import type { FindingStatus, Severity, SystemKind } from '@sentineldesk/contracts';
import type { TenantDb } from '@sentineldesk/database';

/** Days are counted from the day of seeding. */
interface SampleFinding {
  title: string;
  severity: Severity;
  status: FindingStatus;
  owner: string;
  due: number;
  asvs: string;
  fix: string;
  /** The title of the task that fixes it. Left out: nobody planned it yet. */
  task?: string;
  retests?: [tester: string, result: 'passed' | 'failed', on: number, notes: string][];
}
export interface SampleAssessment {
  name: string;
  scope: string;
  status: 'active' | 'completed';
  starts: number;
  ends: number;
  authorizedBy: string;
  participants: string[];
  systems: { name: string; kind: SystemKind; findings: SampleFinding[] }[];
}

/** The findings of design/prototype/data.js, in the same order, so that they get the same numbers. */
export const haldenAssessments: SampleAssessment[] = [
  {
    name: 'Portal review',
    scope: 'The customer portal and its sign-in service, on the staging copy with test accounts.',
    status: 'completed',
    starts: -30,
    ends: -9,
    authorizedBy: 'Mara Lindqvist',
    participants: ['ines', 'tomas'],
    systems: [
      {
        name: 'Customer portal',
        kind: 'web',
        findings: [
          {
            title: 'Stored script in profile names',
            severity: 'high',
            status: 'in_progress',
            owner: 'priya',
            due: 12,
            asvs: 'V1 Encoding and Sanitization',
            fix: 'Encode names on output and reject markup on input.',
            task: 'Escape profile fields',
          },
          {
            title: 'Missing frame protection',
            severity: 'low',
            status: 'closed',
            owner: 'leo',
            due: -6,
            asvs: 'V3 Web Frontend Security',
            fix: 'Send a frame-ancestors policy on every page.',
            task: 'Account overview page',
            retests: [
              ['ines', 'failed', -8, 'Header missing on the billing pages.'],
              ['ines', 'passed', -6, 'Header present on all 14 pages checked.'],
            ],
          },
          {
            title: 'Verbose error pages',
            severity: 'low',
            status: 'open',
            owner: 'jun',
            due: 26,
            asvs: 'V16 Security Logging and Error Handling',
            fix: 'Show a generic message and log the details on the server.',
          },
        ],
      },
      {
        name: 'Sign-in service',
        kind: 'service',
        findings: [
          {
            title: 'Session survives a password change',
            severity: 'high',
            status: 'retest',
            owner: 'jun',
            due: 5,
            asvs: 'V7 Session Management',
            fix: 'Revoke every other session when the password changes.',
            task: 'Revoke old sessions',
          },
          {
            title: 'No limit on reset requests',
            severity: 'medium',
            status: 'in_progress',
            owner: 'priya',
            due: 15,
            asvs: 'V6 Authentication',
            fix: 'Limit requests per account and per address.',
            task: 'Sign-in email limits',
          },
        ],
      },
    ],
  },
  {
    name: 'Tenant isolation test',
    scope: 'Every API that reads or changes data of an organization, with two test organizations.',
    status: 'active',
    starts: -21,
    ends: 21,
    authorizedBy: 'Mara Lindqvist',
    participants: ['ines', 'jun'],
    systems: [
      {
        name: 'Reports API',
        kind: 'api',
        findings: [
          {
            title: 'Reports readable across organizations',
            severity: 'critical',
            status: 'in_progress',
            owner: 'priya',
            due: 4,
            asvs: 'V8 Authorization',
            fix: "Scope the query to the caller's organization and return 404 otherwise.",
            task: 'Scope the Reports API',
          },
          {
            title: 'Export link never expires',
            severity: 'medium',
            status: 'open',
            owner: 'jun',
            due: 21,
            asvs: 'V14 Data Protection',
            fix: 'Expire links after 15 minutes and tie them to the session.',
            task: 'Signing service',
          },
        ],
      },
      {
        name: 'Projects API',
        kind: 'api',
        findings: [
          {
            title: 'Member can archive a project',
            severity: 'high',
            status: 'open',
            owner: 'jun',
            due: 11,
            asvs: 'V8 Authorization',
            fix: 'Check the archive permission on the server.',
          },
          {
            title: 'Unbounded page size',
            severity: 'low',
            status: 'closed',
            owner: 'jun',
            due: -8,
            asvs: 'V4 API and Web Service',
            fix: 'Cap page size at 100 records.',
            task: 'Map unscoped queries',
            retests: [['ines', 'passed', -8, 'Requests for 500 records return 100.']],
          },
          {
            title: 'Task status accepts any value',
            severity: 'medium',
            status: 'retest',
            owner: 'priya',
            due: 6,
            asvs: 'V2 Validation and Business Logic',
            fix: 'Accept only the allowed status changes.',
            task: 'Cross-tenant test suite',
          },
        ],
      },
    ],
  },
  {
    name: 'Release 2.4 check',
    scope: 'What changes in release 2.4: the file service and the admin console, on staging.',
    status: 'active',
    starts: -10,
    ends: 30,
    authorizedBy: 'Mara Lindqvist',
    participants: ['ines', 'mara'],
    systems: [
      {
        name: 'File service',
        kind: 'service',
        findings: [
          {
            title: 'File type trusted from the browser',
            severity: 'high',
            status: 'in_progress',
            owner: 'priya',
            due: 13,
            asvs: 'V5 File Handling',
            fix: 'Detect the type from the file contents.',
            task: 'File type checks',
          },
          {
            title: 'Uploads served from the app domain',
            severity: 'medium',
            status: 'open',
            owner: 'jun',
            due: 28,
            asvs: 'V5 File Handling',
            fix: 'Serve files from a separate domain as downloads.',
            task: 'Download permissions',
          },
        ],
      },
      {
        name: 'Admin console',
        kind: 'web',
        findings: [
          {
            title: 'Role change missing from audit log',
            severity: 'medium',
            status: 'closed',
            owner: 'mara',
            due: 0,
            asvs: 'V16 Security Logging and Error Handling',
            fix: 'Write the audit record in the same transaction.',
            task: 'Export format',
            retests: [['ines', 'passed', 0, 'Changed three roles; all three records appeared.']],
          },
          {
            title: 'Default settings expose version',
            severity: 'low',
            status: 'open',
            owner: 'leo',
            due: 33,
            asvs: 'V13 Configuration',
            fix: 'Remove version headers in production.',
          },
        ],
      },
    ],
  },
];

export const norrvikAssessments: SampleAssessment[] = [
  {
    name: 'Firmware check',
    scope: 'The update channel of the sensors in the lab.',
    status: 'active',
    starts: -4,
    ends: 16,
    authorizedBy: 'Elsa Norberg',
    participants: ['elsa', 'jun'],
    systems: [
      {
        name: 'Update server',
        kind: 'service',
        findings: [
          {
            title: 'Old firmware is still accepted',
            severity: 'high',
            status: 'open',
            owner: 'omar',
            due: 12,
            asvs: '',
            fix: 'Refuse versions older than the one installed.',
            task: 'Signed updates',
          },
        ],
      },
    ],
  },
];

export const peopleInAssessments = (assessments: SampleAssessment[]) =>
  assessments.flatMap(({ participants, systems }) => [
    ...participants,
    ...systems.flatMap(({ findings }) =>
      findings.flatMap(({ owner, retests = [] }) => [owner, ...retests.map(([who]) => who)]),
    ),
  ]);

interface Tools {
  organizationId: string;
  member: (name: string) => string;
  day: (offset: number) => Date;
  /** Writes one line in the audit trail that says that this is sample data. */
  add: (action: string, recordType: string, recordId: string, name: string) => Promise<unknown>;
}

/** Follows the same rules as the app: nobody retested their own fix, and closed ones have a retest. */
export async function seedAssessments(
  tenant: TenantDb,
  assessments: SampleAssessment[],
  { organizationId, member, day, add }: Tools,
) {
  for (const { name, scope, status, starts, ends, authorizedBy, ...more } of assessments) {
    const { id: assessmentId } = await tenant.assessment.create({
      data: {
        organizationId,
        name,
        scope,
        status,
        authorizedBy,
        startsOn: day(starts),
        endsOn: day(ends),
      },
    });
    await tenant.assessmentParticipant.createMany({
      data: more.participants.map((one) => ({
        organizationId,
        assessmentId,
        membershipId: member(one),
      })),
    });
    await add('assessment.created', 'assessment', assessmentId, name);

    for (const { name: systemName, kind, findings } of more.systems) {
      const { id: systemId } = await tenant.system.create({
        data: { organizationId, name: systemName, kind, environment: 'staging' },
      });
      await tenant.assessmentSystem.create({ data: { organizationId, assessmentId, systemId } });
      await add('system.created', 'system', systemId, systemName);
      for (const finding of findings)
        await seedFinding(
          tenant,
          finding,
          { assessmentId, systemId },
          { organizationId, member, day, add },
        );
    }
  }
}

async function seedFinding(
  tenant: TenantDb,
  { title, severity, status, owner, due, asvs, fix, task: taskTitle, retests = [] }: SampleFinding,
  of: { assessmentId: string; systemId: string },
  { organizationId, member, day, add }: Tools,
) {
  const task = taskTitle
    ? await tenant.task.findFirstOrThrow({ where: { organizationId, title: taskTitle } })
    : null;
  const { findingCount: number } = await tenant.organization.update({
    where: { id: organizationId },
    data: { findingCount: { increment: 1 } },
  });
  const { id: findingId } = await tenant.finding.create({
    data: {
      ...of,
      organizationId,
      number,
      title,
      severity,
      status: status === 'closed' ? 'retest' : status,
      fix,
      asvsRef: asvs,
      ownerId: member(owner),
      dueOn: day(due),
      taskId: task?.id ?? null,
      taskEndsOn: task?.endsOn ?? null,
    },
  });
  const part = { organizationId, findingId, cycle: 1 };
  await tenant.findingInvolvement.createMany({
    data: [
      { ...part, membershipId: member(owner), role: 'owner' },
      ...(task ? [{ ...part, membershipId: task.ownerId, role: 'task_owner' as const }] : []),
      ...(status === 'retest' || retests.length
        ? [{ ...part, membershipId: member(owner), role: 'sender' as const }]
        : []),
    ],
  });
  await add('finding.created', 'finding', findingId, title);
  for (const [tester, result, on, notes] of retests) {
    const retest = await tenant.retest.create({
      data: {
        ...part,
        testerId: member(tester),
        result,
        notes,
        severityAtTest: severity,
        at: day(on),
      },
    });
    if (result === 'passed' && status === 'closed')
      await tenant.finding.update({
        where: { id: findingId },
        data: { status: 'closed', closingRetestId: retest.id },
      });
  }
}
