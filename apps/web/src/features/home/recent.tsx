import type { AuditEvent } from '@sentineldesk/contracts';
import Link from 'next/link';
import { Actor } from '@/components/history/actor';
import { historyWords } from '@/components/history/history-words';
import { Moment } from '@/components/moment';
import { useOrganization } from '@/lib/organization';
import { auditPath } from '@/lib/paths';
import { AuditRecord } from '../audit/record';

/** What changed last. Below the work itself, and on a phone at the end of the page. */
export function Recent({ events }: { events: AuditEvent[] }) {
  const { slug: org, role } = useOrganization();
  return (
    <section
      aria-labelledby="recent"
      className="animate-rise after-80 grid grid-cols-1 gap-4 lg:col-start-1 lg:row-start-2"
    >
      <h2 id="recent" className="text-xl">
        {role === 'member' ? 'Your recent changes' : 'Recent changes'}
      </h2>
      <div className="rounded-xl border border-line bg-panel">
        <ol>
          {events.map((event) => (
            <li
              key={event.id}
              className="grid gap-x-6 gap-y-0.5 px-5 py-3 text-sm leading-snug wrap-anywhere not-first:border-t not-first:border-line sm:grid-cols-[minmax(0,1fr)_auto]"
            >
              <div>
                <p>
                  <Actor event={event} /> {historyWords(event)}
                </p>
                <AuditRecord record={event.record} />
              </div>
              <Moment at={event.at} className="text-soft" />
            </li>
          ))}
        </ol>
        <Link
          href={auditPath(org)}
          className="flex min-h-13 items-center border-t border-line px-5 font-medium text-blue hover:underline"
        >
          See the audit trail
        </Link>
      </div>
    </section>
  );
}
