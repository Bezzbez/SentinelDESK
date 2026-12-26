'use client';

import type { Notification, NotificationKind } from '@sentineldesk/contracts';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  ArchiveRestore,
  Clock,
  Mail,
  MailOpen,
  MessageSquare,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  UserRoundCheck,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { Moment } from '@/components/moment';
import { useAnnounce } from '@/components/announcer';
import { Empty } from '@/components/empty';
import { LoadMore } from '@/components/load-more';
import { Handoff } from '@/components/handoff';
import { LoadingRows } from '@/components/loading-rows';
import { PageTitle } from '@/components/page-title';
import { Segments } from '@/components/segments';
import { Button, buttonStyle } from '@/components/ui/button';
import { Problem } from '@/components/ui/notice';
import { dayText } from '@/lib/days';
import { findingPath, notificationsPath, taskPath } from '@/lib/paths';
import { count, sd, severityName } from '@/lib/words';
import { cn } from '@/lib/cn';
import { useCloseGap } from '@/lib/use-close-gap';
import { useSwipe } from '@/lib/use-swipe';
import { RowMenu } from '@/components/row-menu';
import { useOrganization } from '@/lib/organization';
import { useToday } from '@/queries/organization';
import { notificationWords } from './notification-words';
import {
  notificationsQuery,
  unreadQuery,
  useChange,
  useReadAll,
  type Change,
  type Show,
} from './queries';

export function Notifications() {
  const { slug: org } = useOrganization();
  const wanted = useSearchParams().get('show');
  const show: Show = wanted === 'unread' || wanted === 'archived' ? wanted : 'all';
  const query = useInfiniteQuery(notificationsQuery(org, show));
  const { data: shown, error, refetch } = query;

  // The number can be a minute old, and it should say the same as the list that opens now.
  const client = useQueryClient();
  useEffect(() => void client.invalidateQueries(unreadQuery(org)), [client, org]);
  const now = useQuery({ ...unreadQuery(org), enabled: false }).data;

  const announce = useAnnounce();
  const list = useRef<HTMLDivElement>(null);
  const readAll = useReadAll(org, () => {
    announce('Everything up to here is read.');
    // The button is gone now, so its focus moves on instead of getting lost.
    list.current?.focus();
  });
  const newest = shown?.[0];
  // The bell asks every minute. The list only says so, because rows that move by themselves are
  // easy to click by mistake.
  const arrived =
    show !== 'archived' &&
    shown !== undefined &&
    Boolean(now?.newest) &&
    !shown.some(({ id }) => id === now!.newest!.id) &&
    (!newest || now!.newest!.at >= newest.at);
  useEffect(() => {
    if (arrived) announce('There are new notifications.');
  }, [arrived, announce]);
  const showNew = async () => {
    list.current?.focus();
    if ((await refetch()).isSuccess) announce('The new notifications are shown.');
  };
  const change = useChange(org);
  const rows = useRef<HTMLUListElement>(null);
  useCloseGap(rows, shown?.map(({ id }) => id) ?? []);
  const doTo = (row: Notification, to: Change) => {
    change.mutate({ row, to }, { onSuccess: () => announce(said[to]) });
    // The row may be gone now, so its focus moves on instead of getting lost.
    if (to === 'archive' || to === 'restore' || show === 'unread') list.current?.focus();
  };
  const someUnread = Boolean(now?.unread) || shown?.some(({ read }) => !read);

  return (
    <div className="grid grid-cols-1 gap-6">
      <PageTitle>Notifications</PageTitle>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <Segments
          label="Which notifications"
          current={show}
          items={[
            { value: 'all', name: 'All', href: notificationsPath(org) },
            { value: 'unread', name: 'Unread', href: `${notificationsPath(org)}?show=unread` },
            {
              value: 'archived',
              name: 'Archived',
              href: `${notificationsPath(org)}?show=archived`,
            },
          ]}
        />
        {newest && someUnread && show !== 'archived' && (
          <Button look="quiet" busy={readAll.isPending} onClick={() => readAll.mutate(newest.id)}>
            Mark all as read
          </Button>
        )}
      </div>
      <Problem>{(readAll.error ?? change.error)?.message}</Problem>
      <div ref={list} tabIndex={-1} className="grid grid-cols-1 gap-4 outline-none">
        {arrived && !query.isRefetching && (
          <Button look="quiet" className="animate-rise justify-self-center" onClick={showNew}>
            Show new notifications
          </Button>
        )}
        <Handoff
          loading={<LoadingRows what="Loading notifications" />}
          failure={error}
          retry={refetch}
        >
          {shown &&
            (shown.length ? (
              <>
                <ul
                  ref={rows}
                  aria-label="Notifications"
                  className="animate-rise rounded-xl border border-line bg-panel *:first:rounded-t-xl *:last:rounded-b-xl"
                >
                  {shown.map((notification) => (
                    <NotificationRow
                      key={notification.id}
                      notification={notification}
                      onChange={doTo}
                    />
                  ))}
                </ul>
                <LoadMore
                  query={query}
                  action="Show older notifications"
                  end={`All ${count(shown.length, 'notification')} are shown.`}
                />
              </>
            ) : (
              <Nothing show={show} />
            ))}
        </Handoff>
      </div>
    </div>
  );
}

/** Read out once it is saved. */
const said: Record<Change, string> = {
  read: 'Marked as read.',
  unread: 'Marked as unread.',
  archive: 'Archived. You find it under Archived.',
  restore: 'Back in your notifications.',
};

function Nothing({ show }: { show: Show }) {
  const { slug: org } = useOrganization();
  if (show === 'archived')
    return (
      <Empty art="folder" title="Nothing is archived">
        Push a notification to the left, or open its menu, to put it away. Archived ones are removed
        after 90 days like the others.
      </Empty>
    );
  if (show === 'unread')
    return (
      <Empty
        title="Nothing is unread"
        action={
          <Link href={notificationsPath(org)} className={buttonStyle({ look: 'quiet' })}>
            Show all notifications
          </Link>
        }
      >
        New notifications appear here until you open them.
      </Empty>
    );
  return (
    <Empty title="No notifications">
      You are told here when someone gives you a task or a finding, when a task of yours gets a
      comment, when something of yours is due soon or late, and when a fix needs a retest or a
      second person. Most are removed after 90 days.
    </Empty>
  );
}

const icons: Record<NotificationKind, LucideIcon> = {
  assigned: UserRoundCheck,
  comment: MessageSquare,
  due_soon: Clock,
  late: Clock,
  finding_assigned: ShieldAlert,
  retest_wanted: ScanSearch,
  retest_failed: ShieldX,
  confirmation_wanted: UserRoundCheck,
  fix_sent_back: ShieldX,
  finding_closed: ShieldCheck,
  finding_reopened: ShieldAlert,
  finding_due_soon: Clock,
  finding_overdue: Clock,
};

const actions = {
  read: { name: 'Mark as read', Icon: MailOpen },
  unread: { name: 'Mark as unread', Icon: Mail },
  archive: { name: 'Archive', Icon: Archive },
  restore: { name: 'Move back', Icon: ArchiveRestore },
} satisfies Record<Change, { name: string; Icon: LucideIcon }>;

interface RowProps {
  notification: Notification;
  onChange: (row: Notification, to: Change) => void;
}

/** The menu has everything that lies behind the row, for the keyboard and for screen readers. */
function NotificationRow({ notification, onChange }: RowProps) {
  const { slug: org } = useOrganization();
  const today = useToday();
  const { kind, at, read, archived, task, finding } = notification;
  const about = finding
    ? {
        href: findingPath(org, finding.number),
        title: finding.title,
        more: `${sd(finding.number)}, ${severityName[finding.severity]}, due ${dayText(finding.dueOn)}`,
      }
    : task && {
        href: taskPath(org, task.id),
        title: task.title,
        more: `${task.project.name}, end date ${dayText(task.endsOn)}`,
      };
  const Icon = icons[kind];
  const possible: Change[] = archived
    ? ['restore', 'unread']
    : [read ? 'unread' : 'read', 'archive'];
  const front = useRef<HTMLDivElement>(null);
  const behind = useRef<HTMLDivElement>(null);
  const { open, close, handlers } = useSwipe(front, behind);
  return (
    <li className="relative overflow-hidden not-first:border-t not-first:border-line focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-blue">
      <div ref={behind} inert={!open} className="absolute inset-y-0 right-0 flex">
        {possible.map((to) => {
          const { name, Icon: Mark } = actions[to];
          return (
            <button
              key={to}
              type="button"
              onClick={() => {
                close();
                onChange(notification, to);
              }}
              className="grid w-24 place-content-center justify-items-center gap-1 border-l border-line bg-line px-2 text-xs font-semibold transition-colors duration-fast hover:bg-navy"
            >
              <Mark aria-hidden="true" strokeWidth={1.75} className="size-5" />
              {name}
            </button>
          );
        })}
      </div>
      <div
        ref={front}
        {...handlers}
        className="relative flex touch-pan-y gap-3.5 bg-panel px-4 py-3.5 transition-colors duration-fast hover:bg-navy sm:px-5"
      >
        <span className="relative mt-0.5 h-fit text-soft">
          <Icon aria-hidden="true" strokeWidth={1.75} className="size-5" />
          <span
            aria-hidden="true"
            className={cn(
              'absolute -top-1 -right-1 size-2.5 rounded-full border-2 border-panel bg-blue transition-[scale] duration-normal ease-settle',
              read && 'scale-0',
            )}
          />
        </span>
        <div className="min-w-0 flex-1 leading-snug wrap-anywhere">
          <p className={read ? 'text-soft' : 'font-semibold'}>
            {!read && <span className="sr-only">Unread. </span>}
            {notificationWords(notification, today)}
          </p>
          {/* The link covers the row, and the row shows its focus. */}
          {about && (
            <>
              <Link
                href={about.href}
                onClick={() => !read && onChange(notification, 'read')}
                className="mt-0.5 block font-medium outline-none after:absolute after:inset-0"
              >
                {about.title}
              </Link>
              <p className="mt-0.5 text-sm text-soft">{about.more}</p>
            </>
          )}
          <Moment at={at} className="mt-0.5 block text-sm text-soft" />
        </div>
        <div className="relative z-1 -mr-2 self-center">
          <RowMenu
            label={`Actions for ${about?.title ?? 'this notification'}`}
            small
            possible={possible}
            details={actions}
            onAction={(to) => onChange(notification, to)}
          />
        </div>
      </div>
    </li>
  );
}
