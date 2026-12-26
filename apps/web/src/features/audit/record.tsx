import type { AuditEvent } from '@sentineldesk/contracts';
import Link from 'next/link';
import {
  assessmentPath,
  findingPath,
  peoplePath,
  projectPath,
  settingsPath,
  systemsPath,
  taskPath,
  teamsPath,
} from '@/lib/paths';
import { sd } from '@/lib/words';
import { useOrganization } from '@/lib/organization';
import { recordKindName } from './record-kinds';

type Record = AuditEvent['record'];

/** The page that shows a record. An invitation has none: once answered, it is in no list. */
function pageOf(org: string, { kind, id, name, project, number }: Record): string | undefined {
  if (kind === 'project') return project ? projectPath(org, project.slug) : undefined;
  if (kind === 'task') return project ? taskPath(org, id) : undefined;
  if (kind === 'finding') return number === null ? undefined : findingPath(org, number);
  if (kind === 'assessment') return name === null ? undefined : assessmentPath(org, id);
  if (kind === 'system') return systemsPath(org);
  if (kind === 'member') return peoplePath(org);
  if (kind === 'team') return teamsPath(org);
  if (kind === 'organization') return settingsPath(org);
  return undefined;
}

/** What an event is about, under the name it has today. */
export function AuditRecord({ record }: { record: Record }) {
  const { slug: org } = useOrganization();
  const { kind, name, project, number } = record;
  const page = pageOf(org, record);
  return (
    <span className="block leading-snug wrap-anywhere">
      <span className="block text-sm text-soft">
        {recordKindName(kind)}
        {number !== null && ` ${sd(number)}`}
        {kind === 'task' && project && ` in ${project.name}`}
      </span>
      {name === null ? (
        <span className="text-soft">Deleted, or not open to you</span>
      ) : page ? (
        <Link
          href={page}
          className="flex min-h-11 items-center font-medium pointer-fine:min-h-7 transition-colors duration-fast hover:text-blue hover:underline"
        >
          {name}
        </Link>
      ) : (
        name
      )}
    </span>
  );
}
