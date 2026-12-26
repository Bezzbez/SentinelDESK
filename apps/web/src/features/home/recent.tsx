import type { AuditEvent } from '@sentineldesk/contracts';
import Link from 'next/link';
import { Actor } from '@/components/history/actor';
import { historyWords } from '@/components/history/history-words';
import { Moment } from '@/components/moment';
import { useOrganization } from '@/lib/organization';
import { auditPath } from '@/lib/paths';
import { cn } from '@/lib/cn';
import { AuditRecord } from '../audit/record';
import { boxStyle } from './box';

/** What changed last. At the end, below the work itself. */
export function Recent({ events }: { events: AuditEvent[] }) {
  const { slug: org, role } = useOrganization();
  return (
    <section aria-labelledby="recent" className={cn(boxStyle, '@container animate-rise after-80')}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 px-3 pt-1">
        <h2 id="recent" className="text-xl">
          {role === 'member' ? 'Your recent changes' : 'Recent changes'}
        </h2>
        <Link
          href={auditPath(org)}
          className="flex min-h-11 items-center font-medium text-blue hover:underline"
        >
          See the audit trail
        </Link>
      </div>
      <ol className="grid grid-cols-1 @md:grid-cols-2 @5xl:grid-cols-4">
        {events.map((event) => (
          <li
            key={event.id}
            className="grid content-start gap-0.5 px-3 py-2 text-sm leading-snug wrap-anywhere"
          >
            <Moment at={event.at} className="text-soft" />
            <p>
              <Actor event={event} /> {historyWords(event)}
            </p>
            <AuditRecord record={event.record} />
          </li>
        ))}
      </ol>
    </section>
  );
}
