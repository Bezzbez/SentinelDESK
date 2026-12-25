import type { AuditEvent } from '@sentineldesk/contracts';
import Link from 'next/link';
import { peoplePath, projectPath, settingsPath, taskPath, teamsPath } from '@/lib/paths';
import { useOrganization } from '../shell/organization';
import { recordKindName } from './record-kinds';

type Record = AuditEvent['record'];

/** The page that shows a record. An invitation has none: once answered, it is in no list. */
function pageOf(org: string, { kind, id, project }: Record): string | undefined {
  if (kind === 'project') return project ? projectPath(org, project.slug) : undefined;
  if (kind === 'task') return project ? taskPath(org, id) : undefined;
  if (kind === 'member') return peoplePath(org);
  if (kind === 'team') return teamsPath(org);
  if (kind === 'organization') return settingsPath(org);
  return undefined;
}

/** What an event is about, under the name it has today. */
export function AuditRecord({ record }: { record: Record }) {
  const { slug: org } = useOrganization();
  const { kind, name, project } = record;
  const page = pageOf(org, record);
  return (
    <span className="block leading-snug wrap-anywhere">
      <span className="block text-sm text-soft">
        {recordKindName(kind)}
        {kind === 'task' && project && ` in ${project.name}`}
      </span>
      {name === null ? (
        <span className="text-soft">Deleted, or not open to you</span>
      ) : page ? (
        <Link
          href={page}
          className="flex min-h-11 items-center font-medium transition-colors duration-150 hover:text-blue hover:underline"
        >
          {name}
        </Link>
      ) : (
        name
      )}
    </span>
  );
}
