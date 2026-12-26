import { z } from 'zod';
import {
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

const Org = z.strictObject({ org: Slug });
const OrgRecord = z.strictObject({ org: Slug, id: Id });
const OrgProject = z.strictObject({ org: Slug, project: Slug });
const Summary = longText(300);
const Description = longText(10_000);
const Ids = z.array(Id).max(100);
const LeadId = chosenId('Choose a lead.');
const OwnerId = chosenId('Choose an owner.');

/** `active` is false for someone who is suspended or, for a task owner, has lost access to the project. */
export const Person = z.strictObject({ id: Id, name: z.string(), active: z.boolean() });
export type Person = z.infer<typeof Person>;

/** The most serious first. Here because projects and tasks say how serious their findings are. */
export const Severity = z.enum(['critical', 'high', 'medium', 'low']);
export type Severity = z.infer<typeof Severity>;
/** Random and unique in each organization, so that it tells nothing about others. Shown as SD-4821. */
export const FindingNumber = z.coerce.number().int().min(1).max(2_147_483_647);

// ---------- Teams ----------

export const Team = z.strictObject({
  id: Id,
  name: z.string(),
  members: z.array(Person),
  version: Version,
});
export type Team = z.infer<typeof Team>;

export const teams = {
  list: endpoint({
    method: 'GET',
    path: '/orgs/:org/teams',
    params: Org,
    response: z.strictObject({ teams: z.array(Team) }),
  }),
  /** The creator becomes a member. */
  create: endpoint({
    method: 'POST',
    path: '/orgs/:org/teams',
    params: Org,
    body: z.strictObject({ name: Name, memberIds: Ids.default([]) }),
    response: Team,
  }),
  rename: endpoint({
    method: 'PATCH',
    path: '/orgs/:org/teams/:id',
    params: OrgRecord,
    body: z.strictObject({ name: Name, version: Version }),
    response: Team,
  }),
  changeMembers: endpoint({
    method: 'POST',
    path: '/orgs/:org/teams/:id/members',
    params: OrgRecord,
    body: z.strictObject({ add: Ids.default([]), remove: Ids.default([]) }),
    response: Team,
  }),
  /** Its people lose the access that came only from this team. */
  remove: endpoint({ method: 'DELETE', path: '/orgs/:org/teams/:id', params: OrgRecord }),
};

// ---------- Projects ----------

export const ProjectStatus = z.enum(['active', 'completed', 'archived']);
export type ProjectStatus = z.infer<typeof ProjectStatus>;

/** Shared so that the interface offers exactly the steps the API accepts. */
export const nextProjectStatuses: Record<ProjectStatus, readonly ProjectStatus[]> = {
  active: ['completed'],
  completed: ['archived', 'active'],
  archived: ['active'],
};

export const ProjectHealth = z.enum(['blocked', 'at_risk']);
export type ProjectHealth = z.infer<typeof ProjectHealth>;

export const Project = z.strictObject({
  id: Id,
  slug: Slug,
  name: z.string(),
  summary: z.string(),
  lead: Person,
  status: ProjectStatus,
  endsOn: Day.nullable(),
  /**
   * Worked out by the API. Blocked: an open critical finding. At risk: active, not blocked, and
   * with a late task or a finding that is due before its task ends.
   */
  health: ProjectHealth.nullable(),
  tasks: z.strictObject({ total: z.int(), done: z.int(), late: z.int() }),
  /** Those that its tasks fix. `conflicts` are due before their task ends. */
  findings: z.strictObject({ open: z.int(), critical: z.int(), conflicts: z.int() }),
  version: Version,
});
export type Project = z.infer<typeof Project>;

export const ProjectDetails = Project.extend({
  /** Added directly. */
  members: z.array(Person),
  teams: z.array(z.strictObject({ id: Id, name: z.string() })),
  /** Everyone who can own a task here: admins, direct members and people in its teams. */
  people: z.array(Person),
});
export type ProjectDetails = z.infer<typeof ProjectDetails>;

export const projects = {
  /** Ordered by name. */
  list: endpoint({
    method: 'GET',
    path: '/orgs/:org/projects',
    params: Org,
    query: z.strictObject({
      status: ProjectStatus.default('active'),
      health: ProjectHealth.optional(),
      /** Part of the name or the summary. */
      search: longText(120).optional(),
      ...Paging,
    }),
    response: z.strictObject({ projects: z.array(Project), next: Next }),
  }),
  /** The creator and the lead become members. */
  create: endpoint({
    method: 'POST',
    path: '/orgs/:org/projects',
    params: Org,
    body: z.strictObject({
      name: Name,
      summary: Summary.default(''),
      leadId: LeadId,
      endsOn: Day.nullable().default(null),
      memberIds: Ids.default([]),
      teamIds: Ids.default([]),
    }),
    response: ProjectDetails,
  }),
  get: endpoint({
    method: 'GET',
    path: '/orgs/:org/projects/:project',
    params: OrgProject,
    response: ProjectDetails,
  }),
  update: endpoint({
    method: 'PATCH',
    path: '/orgs/:org/projects/:project',
    params: OrgProject,
    body: z.strictObject({
      name: Name.optional(),
      summary: Summary.optional(),
      leadId: LeadId.optional(),
      endsOn: Day.nullable().optional(),
      version: Version,
    }),
    response: ProjectDetails,
  }),
  changeAccess: endpoint({
    method: 'POST',
    path: '/orgs/:org/projects/:project/access',
    params: OrgProject,
    body: z.strictObject({
      addMembers: Ids.default([]),
      removeMembers: Ids.default([]),
      addTeams: Ids.default([]),
      removeTeams: Ids.default([]),
    }),
    response: ProjectDetails,
  }),
  /** active to completed, completed to archived, and back to active from either. */
  changeStatus: endpoint({
    method: 'POST',
    path: '/orgs/:org/projects/:project/status',
    params: OrgProject,
    body: z.strictObject({ status: ProjectStatus, version: Version }),
    response: ProjectDetails,
  }),
};

// ---------- Tasks ----------

export const TaskStatus = z.enum(['todo', 'in_progress', 'in_review', 'done']);
export type TaskStatus = z.infer<typeof TaskStatus>;
export const Priority = z.enum(['low', 'normal', 'high', 'urgent']);
export type Priority = z.infer<typeof Priority>;

/** Shared so that the interface offers exactly the steps the API accepts. */
export const nextStatuses: Record<TaskStatus, readonly TaskStatus[]> = {
  todo: ['in_progress'],
  in_progress: ['in_review', 'todo'],
  in_review: ['done', 'in_progress'],
  done: ['in_progress'],
};

export const Task = z.strictObject({
  id: Id,
  project: z.strictObject({ slug: Slug, name: z.string(), status: ProjectStatus }),
  title: z.string(),
  owner: Person,
  status: TaskStatus,
  priority: Priority,
  startsOn: Day,
  endsOn: Day,
  /** Unfinished, in an active project, and past its end date in the organization's time zone. */
  late: z.boolean(),
  /** The open findings it fixes. It cannot be done before they are closed (R3). */
  findings: z.strictObject({
    open: z.int(),
    worst: Severity.nullable(),
    /** The first due date among them that comes before the end of this unfinished task. */
    conflictOn: Day.nullable(),
  }),
  version: Version,
});
export type Task = z.infer<typeof Task>;

export const TaskDetails = Task.extend({
  description: z.string(),
  doneAt: Timestamp.nullable(),
});
export type TaskDetails = z.infer<typeof TaskDetails>;

export const HistoryEvent = z.strictObject({
  id: Id,
  at: Timestamp,
  /** Their name at that moment. */
  actor: z.string(),
  /** Their name today, if it is another one. */
  actorNow: z.string().nullable(),
  action: z.string(),
  /** Field name to its old and new value, with people already written as names. */
  changes: z.record(
    z.string(),
    z.strictObject({ from: z.string().nullable(), to: z.string().nullable() }),
  ),
  reason: z.string().nullable(),
});
export type HistoryEvent = z.infer<typeof HistoryEvent>;

const inOrder = (task: { startsOn?: string | undefined; endsOn?: string | undefined }) =>
  !task.startsOn || !task.endsOn || task.startsOn <= task.endsOn;
export const wrongOrder = 'The end date must not be before the start date.';

/** Equal ones follow by end date. Upwards, a priority starts at the lowest. */
export const TaskSort = sortedBy('endsOn', 'priority', 'owner', 'title');
export type TaskSort = z.infer<typeof TaskSort>;

const taskFilters = {
  project: Slug.optional(),
  /** A member's id, or "me". */
  owner: z.union([z.literal('me'), Id]).optional(),
  status: TaskStatus.optional(),
  /** true leaves out tasks that are done, and those of projects that have ended. */
  unfinished: z.stringbool().optional(),
  priority: Priority.optional(),
  late: z.stringbool().optional(),
  /** Unfinished and not late, but ending within `dueSoonDays`. */
  dueSoon: z.stringbool().optional(),
  /** Part of the title. */
  search: longText(120).optional(),
  sort: TaskSort.default('endsOn'),
};

export const tasks = {
  /** Only tasks of projects the person can see. */
  list: endpoint({
    method: 'GET',
    path: '/orgs/:org/tasks',
    params: Org,
    query: z.strictObject({ ...taskFilters, ...PagingByName }),
    response: z.strictObject({ tasks: z.array(Task), next: Next }),
  }),
  /** The same tasks as a file. */
  export: endpoint({
    method: 'POST',
    path: '/orgs/:org/tasks/export',
    params: Org,
    query: z.strictObject(taskFilters),
    file: 'csv',
  }),
  create: endpoint({
    method: 'POST',
    path: '/orgs/:org/projects/:project/tasks',
    params: OrgProject,
    body: z
      .strictObject({
        title: Title,
        description: Description.default(''),
        ownerId: OwnerId,
        priority: Priority.default('normal'),
        startsOn: Day,
        endsOn: Day,
      })
      .refine(inOrder, { path: ['endsOn'], message: wrongOrder }),
    response: TaskDetails,
  }),
  get: endpoint({
    method: 'GET',
    path: '/orgs/:org/tasks/:id',
    params: OrgRecord,
    response: TaskDetails,
  }),
  update: endpoint({
    method: 'PATCH',
    path: '/orgs/:org/tasks/:id',
    params: OrgRecord,
    body: z
      .strictObject({
        title: Title.optional(),
        description: Description.optional(),
        ownerId: OwnerId.optional(),
        priority: Priority.optional(),
        startsOn: Day.optional(),
        endsOn: Day.optional(),
        version: Version,
      })
      .refine(inOrder, { path: ['endsOn'], message: wrongOrder }),
    response: TaskDetails,
  }),
  changeStatus: endpoint({
    method: 'POST',
    path: '/orgs/:org/tasks/:id/status',
    params: OrgRecord,
    body: z.strictObject({ status: TaskStatus, version: Version }),
    response: TaskDetails,
  }),
  /** Newest first. */
  history: endpoint({
    method: 'GET',
    path: '/orgs/:org/tasks/:id/history',
    params: OrgRecord,
    query: z.strictObject(Paging),
    response: z.strictObject({ events: z.array(HistoryEvent), next: Next }),
  }),
};

// ---------- Comments ----------

const CommentText = longText(5_000).refine((text) => text !== '', 'Write something first.');

export const Comment = z.strictObject({
  id: Id,
  /** Without `active`: a comment does not tell members who was suspended. */
  author: Person.omit({ active: true }),
  /** null when it was deleted. */
  body: z.string().nullable(),
  createdAt: Timestamp,
  edited: z.boolean(),
  /** Only the author can change it. */
  mine: z.boolean(),
  version: Version,
});
export type Comment = z.infer<typeof Comment>;

export const comments = {
  /** Oldest first. */
  list: endpoint({
    method: 'GET',
    path: '/orgs/:org/tasks/:id/comments',
    params: OrgRecord,
    query: z.strictObject(Paging),
    response: z.strictObject({ comments: z.array(Comment), next: Next }),
  }),
  add: endpoint({
    method: 'POST',
    path: '/orgs/:org/tasks/:id/comments',
    params: OrgRecord,
    body: z.strictObject({ body: CommentText }),
    response: Comment,
  }),
  edit: endpoint({
    method: 'PATCH',
    path: '/orgs/:org/comments/:id',
    params: OrgRecord,
    body: z.strictObject({ body: CommentText, version: Version }),
    response: Comment,
  }),
  remove: endpoint({ method: 'DELETE', path: '/orgs/:org/comments/:id', params: OrgRecord }),
};
