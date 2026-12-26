import { z } from 'zod';
import {
  atLeast,
  chosenId,
  Day,
  Id,
  longText,
  Name,
  Next,
  Paging,
  PagingByName,
  Slug,
  sortedBy,
  Timestamp,
  Title,
  Version,
} from './common';
import { endpoint } from './endpoint';
import {
  FindingNumber,
  HistoryEvent,
  Person,
  Priority,
  ProjectStatus,
  Severity,
  TaskStatus,
} from './work';

const Org = z.strictObject({ org: Slug });
const OrgRecord = z.strictObject({ org: Slug, id: Id });
const OrgFinding = z.strictObject({ org: Slug, number: FindingNumber });
const Ids = z.array(Id).max(100);
const FixerId = chosenId('Choose who fixes it.');
/** Why a rule was bent, or why something closed. Shown in the history. */
const Reason = longText(1_000).superRefine(atLeast(10, 'Give a reason, in a few words.'));

/** Needed to send a finding back instead of confirming its fix. */
export const whatIsMissing = atLeast(10, 'Say what is missing, in a few words.');

/**
 * Only https, so that a link can never run a script or travel unprotected. A name or password
 * inside the address would be shown to everyone who sees the evidence.
 */
export const EvidenceUrl = z
  .string()
  .trim()
  .max(2_000, 'Use at most 2,000 characters.')
  .refine((text) => {
    if (!/^https:\/\/[^\s\\]+$/i.test(text) || !URL.canParse(text)) return false;
    const { protocol, username, password, hostname } = new URL(text);
    return protocol === 'https:' && !username && !password && hostname !== '';
  }, 'Enter a link that starts with https://, without a password in it.')
  // One spelling, so that the database's own check sees what the browser will open.
  .transform((text) => new URL(text).href)
  // Again, because that spelling can be nine times as long.
  .refine((text) => text.length <= 2_000, 'Use at most 2,000 characters.');

// ---------- Systems ----------

export const SystemKind = z.enum(['web', 'api', 'service', 'mobile', 'infrastructure', 'other']);
export type SystemKind = z.infer<typeof SystemKind>;
export const Environment = z.enum(['production', 'staging', 'test']);
export type Environment = z.infer<typeof Environment>;

export const System = z.strictObject({
  id: Id,
  name: z.string(),
  kind: SystemKind,
  environment: Environment,
  version: Version,
});
export type System = z.infer<typeof System>;

/** For admins and managers, who decide what an assessment may test. */
export const systems = {
  /** Ordered by name. */
  list: endpoint({
    method: 'GET',
    path: '/orgs/:org/systems',
    params: Org,
    response: z.strictObject({ systems: z.array(System) }),
  }),
  create: endpoint({
    method: 'POST',
    path: '/orgs/:org/systems',
    params: Org,
    body: z.strictObject({
      name: Name,
      kind: SystemKind,
      environment: Environment.default('production'),
    }),
    response: System,
  }),
  update: endpoint({
    method: 'PATCH',
    path: '/orgs/:org/systems/:id',
    params: OrgRecord,
    body: z.strictObject({
      name: Name.optional(),
      kind: SystemKind.optional(),
      environment: Environment.optional(),
      version: Version,
    }),
    response: System,
  }),
};

// ---------- Findings ----------

export const FindingStatus = z.enum(['open', 'in_progress', 'retest', 'closed']);
export type FindingStatus = z.infer<typeof FindingStatus>;
export const RetestResult = z.enum(['passed', 'failed']);
export type RetestResult = z.infer<typeof RetestResult>;
export const ClosureKind = z.enum(['false_alarm', 'duplicate', 'accepted_risk']);
export type ClosureKind = z.infer<typeof ClosureKind>;

/** R6: a retest of these cannot pass without a link to evidence. */
export const needsEvidence = (severity: Severity) => severity === 'critical' || severity === 'high';

export const Finding = z.strictObject({
  /** Shown as SD-4821. */
  number: FindingNumber,
  title: z.string(),
  severity: Severity,
  status: FindingStatus,
  owner: Person,
  dueOn: Day,
  /** Open, and past its due date in the organization's time zone. */
  overdue: z.boolean(),
  system: System.pick({ id: true, name: true, kind: true }),
  /** Null when the reader is not a participant. */
  assessment: z.strictObject({ id: Id, name: z.string() }).nullable(),
  /** False means "No task yet" (R9). */
  planned: z.boolean(),
  /** The task that fixes it. Null when there is none, or when the reader cannot see its project. */
  task: z
    .strictObject({
      id: Id,
      title: z.string(),
      status: TaskStatus,
      startsOn: Day,
      endsOn: Day,
      late: z.boolean(),
      project: z.strictObject({ slug: Slug, name: z.string(), status: ProjectStatus }),
    })
    .nullable(),
  /** R8: how many days after the due date the unfinished task ends. Null without a conflict. */
  daysShort: z.int().positive().nullable(),
  /** R11: it passed its retest, and a second person has to confirm that. Its status is "retest". */
  awaitsConfirmation: z.boolean(),
  version: Version,
});
export type Finding = z.infer<typeof Finding>;

export const Retest = z.strictObject({
  id: Id,
  /** 1 until the finding is reopened for the first time. */
  cycle: z.int(),
  /** Taken from the session of whoever recorded it, never from the request. */
  tester: Person.omit({ active: true }),
  result: RetestResult,
  notes: z.string(),
  /** Null when there is none, or when the reader may not see evidence. */
  evidenceUrl: z.string().nullable(),
  severity: Severity,
  at: Timestamp,
  /** R11: what the second person decided. Null when nobody has, or when nobody has to. */
  confirmation: z
    .strictObject({
      by: Person.omit({ active: true }),
      /** False: sent back to work. */
      confirmed: z.boolean(),
      notes: z.string(),
      at: Timestamp,
    })
    .nullable(),
});
export type Retest = z.infer<typeof Retest>;

export const Closure = z.strictObject({
  id: Id,
  cycle: z.int(),
  kind: ClosureKind,
  reason: z.string(),
  approver: Person.omit({ active: true }),
  /** Null for other kinds, or when the reader cannot see the other finding. */
  duplicateOf: FindingNumber.nullable(),
  /** For an accepted risk. */
  reviewOn: Day.nullable(),
  at: Timestamp,
});
export type Closure = z.infer<typeof Closure>;

export const Evidence = z.strictObject({
  id: Id,
  label: z.string(),
  /** At least one of these two. */
  url: z.string().nullable(),
  note: z.string(),
  addedBy: Person.omit({ active: true }),
  at: Timestamp,
  /** Whether the reader may take it away. */
  removable: z.boolean(),
});
export type Evidence = z.infer<typeof Evidence>;

export const InvolvementRole = z.enum(['owner', 'task_owner', 'sender']);
export type InvolvementRole = z.infer<typeof InvolvementRole>;

export const FindingDetails = Finding.extend({
  description: z.string(),
  fix: z.string(),
  asvsRef: z.string(),
  cycle: z.int(),
  /**
   * R11: a passed retest closes it only once a second person confirms it, because it is critical
   * or was since it was last opened.
   */
  needsSecondPerson: z.boolean(),
  createdAt: Timestamp,
  /** Newest first, of every cycle. */
  retests: z.array(Retest),
  closures: z.array(Closure),
  /** Null when the reader may not see evidence. Oldest first. */
  evidence: z.array(Evidence).nullable(),
  /** The other open findings that the same task fixes, if the reader can see the task. */
  taskAlsoFixes: z.array(FindingNumber),
  /**
   * What the reader may do with it now, so that the pages never have to guess. The API checks
   * again when they do it.
   */
  may: z.strictObject({
    edit: z.boolean(),
    /** Extend the due date. Not for anyone who owned it in this cycle. */
    relax: z.boolean(),
    /** Lower the severity. Like `relax`, and from Critical only for an admin. */
    lower: z.boolean(),
    plan: z.boolean(),
    /** The next step: start the fix, or send it to retest. */
    advance: z.boolean(),
    retest: z.boolean(),
    /** R11: confirm the passed retest, or send the fix back. */
    confirm: z.boolean(),
    /** Mark the task as done in the step that closes the finding. */
    finishTask: z.boolean(),
    closeWithoutFix: z.boolean(),
    reopen: z.boolean(),
    addEvidence: z.boolean(),
  }),
  /** R5: why the reader cannot retest this. Null when the reason is only their role, or none. */
  involvedAs: InvolvementRole.nullable(),
});
export type FindingDetails = z.infer<typeof FindingDetails>;

/** How many weeks the trend looks back, with the present one. */
export const trendWeeks = 12;

/** What happened to the findings that the reader can see now. Nothing here is an estimate. */
export const FindingTrend = z.strictObject({
  /** How many are open now. */
  open: z.int(),
  /**
   * Weeks from Monday to Sunday in the organization's time zone, the present one last. None is
   * from before the organization existed, so a new one has fewer than 12.
   */
  weeks: z
    .array(
      z.strictObject({
        /** Its Monday. */
        startsOn: Day,
        /** Added in that week, or reopened. */
        opened: z.int(),
        /** Closed in that week, with or without a fix. */
        closed: z.int(),
      }),
    )
    .min(1)
    .max(trendWeeks),
  /** Those that closed in these weeks, each time counted from when it was last opened. */
  closing: z.strictObject({
    count: z.int(),
    /** Half of them took this long or less. Null when none closed. */
    medianDays: z.number().nonnegative().nullable(),
  }),
});
export type FindingTrend = z.infer<typeof FindingTrend>;

const Text = longText(10_000);
const AsvsRef = longText(120);

/** Equal ones follow by severity, then by due date. Upwards, a severity starts at Low. */
export const FindingSort = sortedBy('dueOn', 'severity', 'owner', 'title');
export type FindingSort = z.infer<typeof FindingSort>;

const findingFilters = {
  /** A member's id, or "me". */
  owner: z.union([z.literal('me'), Id]).optional(),
  severity: Severity.optional(),
  status: FindingStatus.optional(),
  /** true leaves out closed ones. */
  open: z.stringbool().optional(),
  assessment: Id.optional(),
  system: Id.optional(),
  project: Slug.optional(),
  task: Id.optional(),
  /** Open, and nobody plans the fix. */
  unplanned: z.stringbool().optional(),
  /** Due before its unfinished task ends. Only for tasks the reader can see. */
  conflict: z.stringbool().optional(),
  /** Part of the title, or a number such as SD-4821. */
  search: longText(120).optional(),
  sort: FindingSort.default('-severity'),
};

export const findings = {
  /** Only findings the person can see. */
  list: endpoint({
    method: 'GET',
    path: '/orgs/:org/findings',
    params: Org,
    query: z.strictObject({ ...findingFilters, ...PagingByName }),
    response: z.strictObject({ findings: z.array(Finding), next: Next }),
  }),
  /** The same findings as a file, without evidence and retests. That it was made is recorded. */
  export: endpoint({
    method: 'POST',
    path: '/orgs/:org/findings/export',
    params: Org,
    query: z.strictObject(findingFilters),
    file: 'csv',
  }),
  /** For each severity, how many of the findings the person can see. */
  numbers: endpoint({
    method: 'GET',
    path: '/orgs/:org/findings/numbers',
    params: Org,
    response: z.record(Severity, z.strictObject({ open: z.int(), total: z.int() })),
  }),
  /** Opened and closed in each of the last weeks. */
  trend: endpoint({
    method: 'GET',
    path: '/orgs/:org/findings/trend',
    params: Org,
    response: FindingTrend,
  }),
  /** Only while the assessment is active. The author is taken from the session. */
  create: endpoint({
    method: 'POST',
    path: '/orgs/:org/assessments/:id/findings',
    params: OrgRecord,
    body: z.strictObject({
      title: Title,
      description: Text.default(''),
      fix: Text.default(''),
      systemId: chosenId('Choose a system.'),
      severity: Severity,
      ownerId: FixerId,
      dueOn: Day,
      asvsRef: AsvsRef.default(''),
    }),
    response: FindingDetails,
  }),
  get: endpoint({
    method: 'GET',
    path: '/orgs/:org/findings/:number',
    params: OrgFinding,
    response: FindingDetails,
  }),
  update: endpoint({
    method: 'PATCH',
    path: '/orgs/:org/findings/:number',
    params: OrgFinding,
    body: z.strictObject({
      title: Title.optional(),
      description: Text.optional(),
      fix: Text.optional(),
      ownerId: FixerId.optional(),
      asvsRef: AsvsRef.optional(),
      severity: Severity.optional(),
      dueOn: Day.optional(),
      /** Needed to lower the severity or to extend the due date (R10). */
      reason: Reason.optional(),
      version: Version,
    }),
    response: FindingDetails,
  }),
  /** Creates the task that fixes it, and links them. */
  plan: endpoint({
    method: 'POST',
    path: '/orgs/:org/findings/:number/plan',
    params: OrgFinding,
    body: z
      .strictObject({
        project: Slug,
        title: Title,
        ownerId: FixerId,
        priority: Priority.default('normal'),
        startsOn: Day,
        endsOn: Day,
        version: Version,
      })
      .refine((task) => task.startsOn <= task.endsOn, {
        path: ['endsOn'],
        message: 'The end date must not be before the start date.',
      }),
    response: FindingDetails,
  }),
  /** Links it to a task that exists, moves it to another one, or with null takes the link away. */
  link: endpoint({
    method: 'POST',
    path: '/orgs/:org/findings/:number/task',
    params: OrgFinding,
    body: z.strictObject({
      taskId: chosenId('Choose a task.').nullable(),
      /** Needed when it already has a task (R10). */
      reason: Reason.optional(),
      version: Version,
    }),
    response: FindingDetails,
  }),
  /** Start the fix, or send it to retest. */
  advance: endpoint({
    method: 'POST',
    path: '/orgs/:org/findings/:number/status',
    params: OrgFinding,
    body: z.strictObject({ status: z.enum(['in_progress', 'retest']), version: Version }),
    response: FindingDetails,
  }),
  /** The only way to close a finding as fixed. A critical one then waits for `confirm`. */
  retest: endpoint({
    method: 'POST',
    path: '/orgs/:org/findings/:number/retests',
    params: OrgFinding,
    body: z.strictObject({
      result: RetestResult,
      notes: longText(5_000).superRefine(
        atLeast(15, 'Describe what you tested and what happened.'),
      ),
      evidenceUrl: EvidenceUrl.nullable().default(null),
      /** When this closes it, also mark its task as done. */
      finishTask: z.boolean().default(false),
      version: Version,
    }),
    response: FindingDetails,
  }),
  /** R11: a second person closes a critical finding that passed its retest, or sends it back. */
  confirm: endpoint({
    method: 'POST',
    path: '/orgs/:org/findings/:number/confirmation',
    params: OrgFinding,
    body: z
      .strictObject({
        confirmed: z.boolean(),
        /** Needed to send it back. */
        notes: longText(1_000).default(''),
        /** Also mark its task as done. */
        finishTask: z.boolean().default(false),
        version: Version,
      })
      .superRefine(({ confirmed, notes }, context) => {
        if (!confirmed) whatIsMissing(notes, context, ['notes']);
      }),
    response: FindingDetails,
  }),
  /** D37: a false alarm, a duplicate or an accepted risk. */
  closeWithoutFix: endpoint({
    method: 'POST',
    path: '/orgs/:org/findings/:number/closure',
    params: OrgFinding,
    body: z.discriminatedUnion('kind', [
      z.strictObject({ kind: z.literal('false_alarm'), reason: Reason, version: Version }),
      z.strictObject({
        kind: z.literal('duplicate'),
        duplicateOf: FindingNumber,
        reason: Reason,
        version: Version,
      }),
      z.strictObject({
        kind: z.literal('accepted_risk'),
        reviewOn: Day,
        reason: Reason,
        version: Version,
      }),
    ]),
    response: FindingDetails,
  }),
  /** Starts a new cycle. Its task goes back to work too (R3). */
  reopen: endpoint({
    method: 'POST',
    path: '/orgs/:org/findings/:number/reopen',
    params: OrgFinding,
    body: z.strictObject({ reason: Reason, version: Version }),
    response: FindingDetails,
  }),
  addEvidence: endpoint({
    method: 'POST',
    path: '/orgs/:org/findings/:number/evidence',
    params: OrgFinding,
    body: z
      .strictObject({
        label: Title,
        url: EvidenceUrl.nullable().default(null),
        note: longText(2_000).default(''),
      })
      .refine(({ url, note }) => url || note, {
        path: ['url'],
        message: 'Add a link, or a note that says where it is kept.',
      }),
    response: FindingDetails,
  }),
  removeEvidence: endpoint({
    method: 'DELETE',
    path: '/orgs/:org/findings/:number/evidence/:id',
    params: z.strictObject({ org: Slug, number: FindingNumber, id: Id }),
  }),
  /** Newest first. */
  history: endpoint({
    method: 'GET',
    path: '/orgs/:org/findings/:number/history',
    params: OrgFinding,
    query: z.strictObject(Paging),
    response: z.strictObject({ events: z.array(HistoryEvent), next: Next }),
  }),
};

// ---------- Assessments ----------

export const AssessmentStatus = z.enum(['draft', 'active', 'completed']);
export type AssessmentStatus = z.infer<typeof AssessmentStatus>;
/** Shared so that the interface offers exactly the steps the API accepts. */
export const nextAssessmentStatuses: Record<AssessmentStatus, readonly AssessmentStatus[]> = {
  draft: ['active'],
  active: ['completed'],
  completed: [],
};

export const Assessment = z.strictObject({
  id: Id,
  name: z.string(),
  status: AssessmentStatus,
  startsOn: Day,
  endsOn: Day,
  systems: z.array(System.pick({ id: true, name: true, kind: true })),
  findings: z.strictObject({ open: z.int(), total: z.int() }),
  version: Version,
});
export type Assessment = z.infer<typeof Assessment>;

export const AssessmentDetails = Assessment.extend({
  scope: z.string(),
  authorizedBy: z.string(),
  authorizationNote: z.string(),
  participants: z.array(Person),
  may: z.strictObject({ manage: z.boolean(), addFinding: z.boolean(), report: z.boolean() }),
});
export type AssessmentDetails = z.infer<typeof AssessmentDetails>;

const Scope = longText(5_000);
/** Often someone outside the organization, so this is a name and not a member. */
const AuthorizedBy = longText(200);
const datesInOrder = (dates: { startsOn?: string | undefined; endsOn?: string | undefined }) =>
  !dates.startsOn || !dates.endsOn || dates.startsOn <= dates.endsOn;
const wrongDates = { path: ['endsOn'], message: 'The end date must not be before the start date.' };

export const AssessmentReport = z.strictObject({
  assessment: AssessmentDetails,
  generatedAt: Timestamp,
  generatedBy: z.string(),
  numbers: z.strictObject({
    total: z.int(),
    open: z.int(),
    fixed: z.int(),
    closedWithoutFix: z.int(),
    bySeverity: z.record(Severity, z.strictObject({ open: z.int(), total: z.int() })),
  }),
  findings: z.array(
    FindingDetails.omit({ may: true, involvedAs: true, taskAlsoFixes: true, version: true }),
  ),
});
export type AssessmentReport = z.infer<typeof AssessmentReport>;

/** More would make a report too large to load. */
export const mostFindings = 500;
export const mostEvidence = 50;
export const mostEvidenceTogether = 2_000;
export const mostFailedRetests = 100;

export const AssessmentSort = sortedBy('startsOn', 'name');
export type AssessmentSort = z.infer<typeof AssessmentSort>;

export const assessments = {
  /** Only those the person takes part in, or all for an admin. */
  list: endpoint({
    method: 'GET',
    path: '/orgs/:org/assessments',
    params: Org,
    query: z.strictObject({
      status: AssessmentStatus.optional(),
      sort: AssessmentSort.default('-startsOn'),
      ...PagingByName,
    }),
    response: z.strictObject({ assessments: z.array(Assessment), next: Next }),
  }),
  /** Starts as a draft. The creator takes part. */
  create: endpoint({
    method: 'POST',
    path: '/orgs/:org/assessments',
    params: Org,
    body: z
      .strictObject({
        name: Name,
        scope: Scope.default(''),
        authorizedBy: AuthorizedBy.default(''),
        authorizationNote: longText(2_000).default(''),
        startsOn: Day,
        endsOn: Day,
        systemIds: Ids.default([]),
        participantIds: Ids.default([]),
      })
      .refine(datesInOrder, wrongDates),
    response: AssessmentDetails,
  }),
  get: endpoint({
    method: 'GET',
    path: '/orgs/:org/assessments/:id',
    params: OrgRecord,
    response: AssessmentDetails,
  }),
  update: endpoint({
    method: 'PATCH',
    path: '/orgs/:org/assessments/:id',
    params: OrgRecord,
    body: z
      .strictObject({
        name: Name.optional(),
        scope: Scope.optional(),
        authorizedBy: AuthorizedBy.optional(),
        authorizationNote: longText(2_000).optional(),
        startsOn: Day.optional(),
        endsOn: Day.optional(),
        /** All of them. One that has findings cannot be left out. */
        systemIds: Ids.optional(),
        version: Version,
      })
      .refine(datesInOrder, wrongDates),
    response: AssessmentDetails,
  }),
  changeParticipants: endpoint({
    method: 'POST',
    path: '/orgs/:org/assessments/:id/participants',
    params: OrgRecord,
    body: z.strictObject({ add: Ids.default([]), remove: Ids.default([]) }),
    response: AssessmentDetails,
  }),
  /** Starting needs a scope, who authorized it and at least one system. */
  changeStatus: endpoint({
    method: 'POST',
    path: '/orgs/:org/assessments/:id/status',
    params: OrgRecord,
    body: z.strictObject({ status: AssessmentStatus, version: Version }),
    response: AssessmentDetails,
  }),
  /** Only recorded data. */
  report: endpoint({
    method: 'GET',
    path: '/orgs/:org/assessments/:id/report',
    params: OrgRecord,
    response: AssessmentReport,
  }),
};
