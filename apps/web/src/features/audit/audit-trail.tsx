'use client';

import { audit, type AuditEvent, type Role } from '@sentineldesk/contracts';
import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { Download } from '@/components/download';
import { Empty } from '@/components/empty';
import { LoadMore } from '@/components/load-more';
import { LoadProblem } from '@/components/load-problem';
import { LoadingRows } from '@/components/loading-rows';
import { OnYourClock } from '@/components/moment';
import { NoMatch } from '@/components/no-match';
import { PageTitle } from '@/components/page-title';
import { Cell, Row, Table } from '@/components/ui/table';
import { download } from '@/lib/api';
import { cn } from '@/lib/cn';
import { fullMoment } from '@/lib/format';
import { count } from '@/lib/words';
import { zoneName } from '@/components/time-zone-select';
import { useOrganization } from '@/lib/organization';
import { organizationQuery } from '@/queries/organization';
import { Actor } from '@/components/history/actor';
import { historyWords } from '@/components/history/history-words';
import { AuditFilters } from './audit-filters';
import {
  datesProblem,
  readFilters,
  startFilters,
  toAddress,
  toQuery,
  type Filters,
} from './filters';
import { auditQuery } from './queries';
import { AuditRecord } from './record';

/** docs/decisions.md, D33. */
const about: Record<Role, string> = {
  admin: 'Everything that changed in this organization.',
  manager:
    'What changed in the projects, tasks, findings and assessments you can see. Other things you did, such as changing a team, are not listed.',
  member: 'What you did yourself. An admin can see what others did.',
};
const nothing: Record<Role, string> = {
  admin: 'Every change to people, projects, tasks and findings is recorded here.',
  manager: 'Changes appear here as soon as someone works in a project you can see.',
  member: 'Changes you make appear here, such as moving a task or adding a comment.',
};

/** Who changed what, and when. The filters live in the address, so a view can be kept or shared. */
export function AuditTrail() {
  const { slug: org, role } = useOrganization();
  // The API counts days in the organization's time zone, so the list tells the time there too.
  const organization = useQuery(organizationQuery(org));
  const timeZone = organization.data?.timeZone;

  const read = readFilters(useSearchParams());
  // Members have no such filter, so an address from someone else must not leave them with nothing.
  const filters = role === 'member' ? { ...read, actor: startFilters.actor } : read;
  const problem = datesProblem(filters);
  const shown = toQuery(filters);
  const query = useInfiniteQuery({
    ...auditQuery(org, shown),
    placeholderData: keepPreviousData,
    enabled: !problem,
  });
  const events = query.data;
  const failure = query.error ?? organization.error;

  const show = (next: Filters) =>
    window.history.replaceState(null, '', window.location.pathname + toAddress(next));

  return (
    <div className="grid grid-cols-1 gap-6">
      <header>
        <PageTitle>Audit trail</PageTitle>
        <p className="mt-1 max-w-prose text-soft">
          {about[role]}
          {timeZone && ` Times are in the organization's time zone (${zoneName(timeZone)}).`}
        </p>
      </header>
      <div className="grid grid-cols-1 gap-4">
        <AuditFilters
          filters={filters}
          problem={problem}
          onChange={(changed) => show({ ...filters, ...changed })}
        />
        {!problem && (
          <>
            <Download
              query={shown}
              what="change"
              hidden={role !== 'admin' || !events?.length}
              get={(asked, on) => download(audit.export, { params: { org }, query: asked }, on)}
            >
              <p role="status" className="text-sm text-soft">
                {query.isPlaceholderData
                  ? 'Loading changes'
                  : events && (query.hasNextPage ? 'Newest ' : '') + count(events.length, 'change')}
              </p>
            </Download>
            {events && timeZone ? (
              <div
                className={cn(
                  'animate-rise grid gap-4 transition-opacity duration-fast',
                  query.isPlaceholderData && 'opacity-60',
                )}
              >
                {events.length ? (
                  <>
                    <Events events={events} timeZone={timeZone} />
                    <LoadMore
                      query={query}
                      action="Show older changes"
                      end={`All ${count(events.length, 'change')} are shown.`}
                    />
                  </>
                ) : toAddress(filters) ? (
                  <NoMatch
                    title="No matching changes"
                    advice="Try other dates or fewer filters."
                    action="Clear the filters"
                    onClear={() => show(startFilters)}
                  />
                ) : (
                  <Empty title="Nothing has changed yet">{nothing[role]}</Empty>
                )}
              </div>
            ) : failure ? (
              <LoadProblem
                failure={failure}
                retry={() => {
                  void organization.refetch();
                  void query.refetch();
                }}
              />
            ) : (
              <LoadingRows what="Loading the audit trail" />
            )}
          </>
        )}
      </div>
    </div>
  );
}

function Events({ events, timeZone }: { events: AuditEvent[]; timeZone: string }) {
  return (
    <Table label="Audit trail" columns={['Who', 'What happened', 'Record', 'When']}>
      {events.map((event) => (
        <Row key={event.id}>
          <Cell className="align-top wrap-anywhere columns:min-w-32">
            <Actor event={event} />
          </Cell>
          {/* On phones it follows the name directly, and together they are a sentence. */}
          <Cell className="align-top">
            <div className="min-w-0 leading-snug wrap-anywhere">
              <p className="first-letter:uppercase">{historyWords(event)}</p>
              {event.reason && <p className="mt-1 text-sm text-soft">Reason: {event.reason}</p>}
            </div>
          </Cell>
          {/* It starts with the kind of record, so on phones it needs no word in front of it. */}
          <Cell className="align-top columns:min-w-52">
            <AuditRecord record={event.record} />
          </Cell>
          <Cell label="When" className="align-top columns:whitespace-nowrap">
            <div>
              <time dateTime={event.at}>{fullMoment(event.at, timeZone)}</time>
              <OnYourClock at={event.at} zone={timeZone} />
            </div>
          </Cell>
        </Row>
      ))}
    </Table>
  );
}
