import type { ClosureKind, FindingStatus, Severity } from '@sentineldesk/contracts';
import { randomUUID } from 'node:crypto';
import { fromDay, toDay } from '../../core/dates';
import type { Harness, Person } from '../organizations/testing';
import { createScene } from '../tasks/testing';
import { newNumber } from './repository';

export const day = (offset: number) => toDay(new Date(Date.now() + offset * 86_400_000));
export const evidenceUrl = 'https://evidence.example/reports/7';

export type Lab = Awaited<ReturnType<typeof createLab>>;

interface NewFinding {
  severity?: Severity;
  status?: Exclude<FindingStatus, 'closed'>;
  title?: string;
  /** By default the task of the scene. Null leaves it unplanned. */
  task?: { id: string; endsOn: Date; ownerId: string } | null;
  owner?: { membershipId: string };
  dueIn?: number;
  assessmentId?: string;
}

/**
 * The scene of a project, and next to it an active assessment. Who sees a finding, and why:
 * `manager`, `member` (owns the task) and `colleague` through the project; `auditor` (a manager)
 * and `tester` (a member) through the assessment; `owner` (a member) because it is theirs;
 * `outsider` (a member) and `otherManager` not at all.
 */
export async function createLab(h: Harness) {
  const scene = await createScene(h);
  const { org, inOrg } = scene;
  const organizationId = org.id;
  const [auditor, tester, owner] = await Promise.all([
    h.createPerson(org, 'manager'),
    h.createPerson(org, 'member'),
    h.createPerson(org, 'member'),
  ]);

  const createAssessment = (
    participants: { membershipId: string }[],
    status: 'draft' | 'active' | 'completed' = 'active',
    name = 'Winter review',
  ) =>
    inOrg(async (t) => {
      const system = await t.system.create({
        data: {
          organizationId,
          name: `Reports API ${randomUUID().slice(0, 8)}`,
          kind: 'api',
          environment: 'production',
        },
      });
      const assessment = await t.assessment.create({
        data: {
          organizationId,
          name,
          status,
          scope: 'The Reports API in production.',
          authorizedBy: 'Head of Engineering',
          startsOn: fromDay(day(-20)),
          endsOn: fromDay(day(20)),
        },
      });
      const inIt = { organizationId, assessmentId: assessment.id };
      await t.assessmentSystem.create({ data: { ...inIt, systemId: system.id } });
      await t.assessmentParticipant.createMany({
        data: participants.map(({ membershipId }) => ({ ...inIt, membershipId })),
      });
      return { ...assessment, system, url: `${scene.base}/assessments/${assessment.id}` };
    });
  const assessment = await createAssessment([auditor, tester]);
  const { system } = assessment;

  const createFinding = ({
    severity = 'medium',
    status = 'open',
    title = 'Reports readable across organizations',
    task = scene.task,
    owner: by = owner,
    dueIn = 30,
    assessmentId = assessment.id,
  }: NewFinding = {}) =>
    inOrg(async (t) => {
      const number = await newNumber(t, organizationId);
      const inScope = await t.assessmentSystem.findFirstOrThrow({ where: { assessmentId } });
      const finding = await t.finding.create({
        data: {
          organizationId,
          number,
          assessmentId,
          systemId: inScope.systemId,
          title,
          severity,
          status,
          ownerId: by.membershipId,
          dueOn: fromDay(day(dueIn)),
          taskId: task?.id ?? null,
          taskEndsOn: task?.endsOn ?? null,
        },
      });
      const part = { organizationId, findingId: finding.id, cycle: 1 };
      await t.findingInvolvement.create({
        data: { ...part, membershipId: by.membershipId, role: 'owner' },
      });
      if (task)
        await t.findingInvolvement.create({
          data: { ...part, membershipId: task.ownerId, role: 'task_owner' },
        });
      return { ...finding, url: `${scene.base}/findings/${number}` };
    });
  type Created = Awaited<ReturnType<typeof createFinding>>;

  /** As the API leaves it after a passed retest, or after closing without a fix. */
  const close = (
    { id }: { id: string },
    as: { kind?: ClosureKind; reviewIn?: number; duplicateOfId?: string } = {},
  ) =>
    inOrg(async (t) => {
      const { cycle, severity } = await t.finding.findUniqueOrThrow({ where: { id } });
      const about = { organizationId, findingId: id, cycle };
      if (as.kind) {
        const closure = await t.closure.create({
          data: {
            ...about,
            kind: as.kind,
            reason: 'Decided in the weekly review.',
            approverId: scene.admin.membershipId,
            severityAtClose: severity,
            duplicateOfId: as.duplicateOfId ?? null,
            reviewOn: as.reviewIn === undefined ? null : fromDay(day(as.reviewIn)),
          },
        });
        await t.finding.update({
          where: { id },
          data: { status: 'closed', closingClosureId: closure.id },
        });
        return;
      }
      const retest = await t.retest.create({
        data: {
          ...about,
          testerId: tester.membershipId,
          result: 'passed',
          notes: 'Asked for the report as another customer: 404.',
          evidenceUrl,
          severityAtTest: severity,
        },
      });
      if (severity === 'critical')
        await t.retestConfirmation.create({
          data: {
            organizationId,
            findingId: id,
            retestId: retest.id,
            confirmerId: scene.admin.membershipId,
            confirmed: true,
          },
        });
      await t.finding.update({
        where: { id },
        data: { status: 'closed', closingRetestId: retest.id },
      });
    });

  /** As the API leaves a critical one: it waits for the second person. */
  const passRetest = ({ id }: { id: string }) =>
    inOrg(async (t) => {
      // Someone who can see nothing of it, so that everyone else can still be the second person.
      const retest = await t.retest.create({
        data: {
          organizationId,
          findingId: id,
          cycle: 1,
          testerId: scene.otherMember.membershipId,
          result: 'passed',
          notes: 'Asked for the report as another customer: 404.',
          evidenceUrl,
          severityAtTest: 'critical',
        },
      });
      await t.finding.update({ where: { id }, data: { confirmingRetestId: retest.id } });
    });

  return {
    ...scene,
    passRetest,
    outsider: scene.otherMember,
    auditor,
    tester,
    owner,
    system,
    assessment,
    createAssessment,
    createFinding,
    close,
    now: ({ id }: { id: string }) => inOrg((t) => t.finding.findUniqueOrThrow({ where: { id } })),
    /** Calls an action of a finding with its version of this moment. */
    act: async (by: Person, finding: Created, action: string, body: object = {}) => {
      const { version } = await inOrg((t) =>
        t.finding.findUniqueOrThrow({ where: { id: finding.id } }),
      );
      return action === 'edit'
        ? by.client.call('patch', finding.url, { version, ...body })
        : by.client.call('post', `${finding.url}/${action}`, { version, ...body });
    },
  };
}
