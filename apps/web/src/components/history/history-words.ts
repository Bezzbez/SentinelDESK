import { ClosureKind, Day, Role, type HistoryEvent } from '@sentineldesk/contracts';
import { dayText } from '@/lib/days';
import { roleName, withArticle } from '@/lib/format';
import {
  assessmentStatusName,
  count,
  environmentName,
  findingStatusName,
  priorityName,
  projectStatusName,
  severityName,
  systemKindName,
  taskStatusName,
} from '@/lib/words';
import { zoneName } from '@/components/time-zone-select';

type Changes = HistoryEvent['changes'];

/** Maps, because the names come from saved events: `constructor` must not find anything. */
const mapOf = <Value>(known: Record<string, Value>) => new Map(Object.entries(known));
const fieldName = mapOf({
  startsOn: 'the start date',
  endsOn: 'the end date',
  timeZone: 'the time zone',
  dueOn: 'the due date',
  asvsRef: 'the ASVS reference',
  authorizedBy: 'who authorized it',
  authorizationNote: 'the note about the authorization',
});
const valueName = mapOf<Record<string, string>>({
  status: {
    ...assessmentStatusName,
    ...findingStatusName,
    ...taskStatusName,
    ...projectStatusName,
  },
  severity: severityName,
  kind: systemKindName,
  environment: environmentName,
  priority: priorityName,
  role: roleName,
});
const quoted = ['title', 'name', 'summary', 'scope', 'authorizationNote', 'task'];
const list = new Intl.ListFormat('en-GB');

/** Sentences for lists of people and teams, which hold only who came and who went. */
const lists = mapOf({
  members: { to: 'added', from: 'removed' },
  teams: { to: 'added team access for', from: 'removed team access for' },
  participants: { to: 'added', from: 'removed' },
  systems: { to: 'added the system', from: 'removed the system' },
});

function valueText(field: string, value: string | null): string {
  if (!value) return 'nothing';
  if (field === 'timeZone') return zoneName(value);
  if (field.endsWith('On') && Day.safeParse(value).success) return dayText(value);
  if (quoted.includes(field)) return `“${value}”`;
  return mapOf(valueName.get(field) ?? {}).get(value) ?? value;
}

/** What the changed fields say by themselves, or nothing when there are none to read. */
function changesText(changes: Changes): string {
  const fields: string[] = [];
  const others: string[] = [];
  for (const [field, { from, to }] of Object.entries(changes)) {
    const words = lists.get(field);
    if (words) {
      if (to) others.push(`${words.to} ${to}`);
      if (from) others.push(`${words.from} ${from}`);
      continue;
    }
    const name = fieldName.get(field) ?? `the ${field}`;
    // Long texts are stored without their old and new value.
    if (from === null && to === null) fields.push(name);
    else fields.push(`${name} from ${valueText(field, from)} to ${valueText(field, to)}`);
  }
  return list.format([...(fields.length ? [`changed ${list.format(fields)}`] : []), ...others]);
}

/** For events that are the same every time. */
const always = (text: string) => () => text;
/** For events about fields. The text is for a reader who may not see their values. */
const fieldsOr = (text: string) => (changes: Changes) => changesText(changes) || text;

const closureAs: Record<ClosureKind, string> = {
  false_alarm: 'a false alarm',
  duplicate: 'a duplicate',
  accepted_risk: 'an accepted risk',
};

/** Older records of a download don't say with which filters it was made. */
const filtered = (filters?: Changes[string]) => (filters?.to ? `, filtered by: ${filters.to}` : '');

const roleIn = ({ role }: Changes) => Role.safeParse(role?.to).data;

/** Every action the API writes. */
const actions = mapOf<(changes: Changes) => string>({
  'organization.created': always('created the organization'),
  'organization.updated': fieldsOr('changed the settings'),
  'organization.suspended': always('suspended the organization'),
  'organization.restored': always('restored the organization'),
  'organization.audit_exported': ({ rows, filters }) =>
    `downloaded the audit trail${rows?.to ? ` (${count(Number(rows.to), 'change')})` : ''}${filtered(filters)}`,
  'organization.findings_exported': ({ rows, filters }) =>
    `downloaded ${rows?.to ? count(Number(rows.to), 'finding') : 'findings'}${filtered(filters)}`,
  'organization.tasks_exported': ({ rows, filters }) =>
    `downloaded ${rows?.to ? count(Number(rows.to), 'task') : 'tasks'}${filtered(filters)}`,
  'member.role_changed': fieldsOr('changed the role'),
  'member.suspended': always('suspended the member'),
  'member.restored': always('restored the member'),
  'member.left': always('left the organization'),
  'member.sessions_ended': always('signed the member out everywhere'),
  'invitation.sent': (changes) => {
    const role = roleIn(changes);
    const email = changes.email?.to;
    return email && role ? `invited ${email} as ${withArticle[role]}` : 'sent an invitation';
  },
  'invitation.accepted': (changes) => {
    const role = roleIn(changes);
    return `accepted the invitation${role ? ` and joined as ${withArticle[role]}` : ''}`;
  },
  'invitation.revoked': always('revoked the invitation'),
  'team.created': always('created the team'),
  'team.renamed': fieldsOr('changed the name'),
  'team.members_changed': fieldsOr('changed who is in the team'),
  // The team is gone, so this is the only place that still has its name.
  'team.deleted': ({ name }) =>
    `deleted the team${name?.from ? ` ${valueText('name', name.from)}` : ''}`,
  'project.created': always('created the project'),
  'project.updated': fieldsOr('changed the project'),
  'project.access_changed': fieldsOr('changed who has access'),
  'project.status_changed': fieldsOr('changed the status'),
  'task.created': always('created the task'),
  'task.updated': fieldsOr('changed the task'),
  'task.status_changed': fieldsOr('changed the status'),
  'comment.added': always('added a comment'),
  'comment.edited': always('edited a comment'),
  'comment.deleted': always('deleted a comment'),
  'system.created': always('added the system'),
  'system.updated': fieldsOr('changed the system'),
  'assessment.created': always('created the assessment'),
  'assessment.updated': fieldsOr('changed the assessment'),
  'assessment.participants_changed': fieldsOr('changed who takes part'),
  'assessment.status_changed': fieldsOr('changed the status'),
  'finding.created': always('recorded the finding'),
  'finding.updated': fieldsOr('changed the finding'),
  // The task is named only to those who can open it.
  'finding.planned': ({ task }) =>
    task?.to ? `planned the fix in the task ${valueText('task', task.to)}` : 'planned the fix',
  'finding.moved': ({ task }) =>
    task?.to
      ? `moved the fix from ${valueText('task', task.from)} to ${valueText('task', task.to)}`
      : 'moved the fix to another task',
  'finding.unplanned': ({ task }) =>
    `took the fix out of ${task?.from ? `the task ${valueText('task', task.from)}` : 'its task'}`,
  'finding.status_changed': ({ status }) =>
    status?.to === 'retest' ? 'sent the fix to retest' : 'started the fix',
  'finding.retest_passed': always('retested the fix: it passed, and the finding is closed'),
  'finding.retest_to_confirm': always('retested the fix: it passed, and waits to be confirmed'),
  'finding.fix_confirmed': always('confirmed the fix, and the finding is closed'),
  'finding.fix_sent_back': always('did not confirm the fix and sent it back'),
  'finding.retest_failed': always('retested the fix: it failed'),
  'finding.closed_without_fix': ({ closure, reviewOn }) => {
    const kind = ClosureKind.safeParse(closure?.to).data;
    const review = reviewOn?.to ? `, to be reviewed on ${dayText(reviewOn.to)}` : '';
    return `closed it without a fix${kind ? ` as ${closureAs[kind]}` : ''}${review}`;
  },
  'finding.reopened': always('reopened the finding'),
  'finding.evidence_added': always('added evidence'),
  'finding.evidence_removed': always('removed evidence'),
});

/** What happened, as the rest of a sentence that starts with a name. */
export function historyWords({ action, changes }: Pick<HistoryEvent, 'action' | 'changes'>) {
  const known = actions.get(action);
  if (known) return known(changes);
  // Events are kept for ever, so older and newer kinds appear. The name of the action is honest.
  return `${changesText(changes) || "did something that this page can't describe"} (${action})`;
}
