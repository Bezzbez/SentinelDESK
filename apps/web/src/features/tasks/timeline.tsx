'use client';

import { TaskStatus, type Task } from '@sentineldesk/contracts';
import Link from 'next/link';
import { useEffect, useMemo, useRef } from 'react';
import { Late } from '@/components/flag';
import { cn } from '@/lib/cn';
import { dayText } from '@/lib/days';
import { taskPath } from '@/lib/paths';
import { taskStatusName } from '@/lib/words';
import { useOrganization } from '../shell/organization';
import { useToday } from '../shell/queries';
import { scaleFor } from './scale';
import { Ends, TaskFindings } from './task-parts';

const barStyle: Record<TaskStatus, string> = {
  todo: 'border-field bg-navy',
  in_progress: 'border-blue bg-blue/40',
  in_review: 'border-violet bg-violet/40',
  done: 'border-blue bg-blue',
};

/** In pixels: the class h-17 on the row with the months. */
const headerHeight = 68;

/** The part to the right of the names. The bars, the months and the line for today share it. */
const lane = 'absolute inset-y-0 left-60 right-36 hidden @2xl:block';

/**
 * One list for everyone. Wide screens add the bars, which are hidden from screen readers because
 * each row already says the same in words. Positions are set through React's style, which the
 * browser allows under our Content Security Policy when it happens after the page has loaded.
 */
export function Timeline({ tasks }: { tasks: Task[] }) {
  const { slug: org } = useOrganization();
  const today = useToday();
  const frame = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLDivElement>(null);
  const scale = useMemo(() => today && scaleFor(tasks, today), [tasks, today]);
  const ordered = useMemo(
    () => tasks.toSorted((a, b) => (a.startsOn + a.endsOn < b.startsOn + b.endsOn ? -1 : 1)),
    [tasks],
  );

  // A long project opens at its first unfinished task, and at today if that task is later.
  const ready = Boolean(scale);
  useEffect(() => {
    if (!ready || !frame.current || !mark.current) return;
    const row = frame.current.querySelector<HTMLElement>('li:not([data-done])');
    const bar = row?.querySelector<HTMLElement>('[data-bar]');
    frame.current.scrollLeft = Math.min(
      mark.current.offsetLeft - frame.current.clientWidth / 4,
      (bar?.offsetLeft ?? Infinity) - 12,
    );
    frame.current.scrollTop = (row?.offsetTop ?? 0) - headerHeight;
  }, [ready]);

  return (
    <div className="@container grid gap-3">
      {/* Each row says its status in words, so this is only for the colors. */}
      <ul
        aria-hidden="true"
        className="hidden flex-wrap gap-x-5 gap-y-1 text-sm text-soft @2xl:flex"
      >
        {TaskStatus.options.map((status) => (
          <li key={status} className="flex items-center gap-2">
            <span className={cn('h-3 w-6 rounded-[4px] border', barStyle[status])} />
            {taskStatusName[status]}
          </li>
        ))}
        <li className="flex items-center gap-2">
          <span className="ml-2.5 h-4 border-l-2 border-dashed border-ink" />A finding is due
        </li>
      </ul>
      <div
        ref={frame}
        role="region"
        aria-label="Timeline"
        tabIndex={0}
        className="relative rounded-xl border border-line bg-panel @2xl:max-h-[80dvh] @2xl:overflow-auto"
      >
        <div
          className="relative @2xl:min-w-(--wide)"
          style={{ '--wide': `${24 + (scale ? scale.labels.length : 0) * 5}rem` } as object}
        >
          {scale && today && (
            <div
              aria-hidden="true"
              className="sticky top-0 z-3 hidden h-17 border-b border-line bg-panel text-sm text-soft @2xl:block"
            >
              <span className="sticky left-0 z-1 flex h-full w-60 items-center border-r border-line bg-panel px-4">
                Task
              </span>
              <div className={lane}>
                {scale.labels.map(({ name, at }) => (
                  <span
                    key={at}
                    className="absolute top-2 border-l border-line pl-2 whitespace-nowrap"
                    style={{ left: `${at}%` }}
                  >
                    {name}
                  </span>
                ))}
                <span
                  className="absolute bottom-1.5 -translate-x-1/2 rounded-md bg-line px-2 py-0.5 font-medium whitespace-nowrap text-ink"
                  style={{ left: `${scale.at(today)}%` }}
                >
                  Today, {dayText(today)}
                </span>
              </div>
            </div>
          )}
          {scale && today && (
            <div aria-hidden="true" className={cn(lane, 'pointer-events-none')}>
              <div
                ref={mark}
                className="absolute inset-y-0 border-l border-blue/60"
                style={{ left: `${scale.at(today)}%` }}
              />
            </div>
          )}
          <ul aria-label="Tasks by start date">
            {ordered.map((task) => (
              <li
                key={task.id}
                data-done={task.status === 'done' || undefined}
                className="relative border-line not-first:border-t @2xl:flex @2xl:min-h-14"
              >
                <div className="px-4 pt-1 pb-3 leading-snug @2xl:sticky @2xl:left-0 @2xl:z-2 @2xl:w-60 @2xl:shrink-0 @2xl:border-r @2xl:border-line @2xl:bg-panel @2xl:pb-2">
                  <Link
                    href={taskPath(org, task.id)}
                    className="flex min-h-11 items-center font-medium wrap-anywhere transition-colors duration-150 hover:text-blue hover:underline"
                  >
                    {task.title}
                  </Link>
                  <p className="text-sm wrap-anywhere text-soft">
                    {task.owner.name}, {taskStatusName[task.status].toLowerCase()}
                  </p>
                  <p className="mt-0.5 text-sm @2xl:sr-only">
                    {dayText(task.startsOn)} to {dayText(task.endsOn)}
                    {task.late && (
                      <span className="ml-3">
                        <Late />
                      </span>
                    )}
                  </p>
                  <p className="text-sm empty:hidden">
                    <TaskFindings task={task} />
                  </p>
                </div>
                {scale && (
                  <div aria-hidden="true" className={lane}>
                    <Bar task={task} from={scale.at(task.startsOn)} to={scale.at(task.endsOn, 1)} />
                    {task.findings.conflictOn && (
                      // R8: the day a finding is due, before the task that fixes it ends.
                      <span
                        className="absolute top-1/2 h-9 -translate-y-1/2 border-l-2 border-dashed border-ink"
                        style={{ left: `${scale.at(task.findings.conflictOn, 1)}%` }}
                      />
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

function Bar({ task, from, to }: { task: Task; from: number; to: number }) {
  return (
    <>
      <span
        data-bar
        className={cn(
          'absolute top-1/2 h-4 min-w-1.5 -translate-y-1/2 rounded-[5px] border',
          barStyle[task.status],
        )}
        style={{ left: `${from}%`, width: `${to - from}%` }}
      />
      <span
        className="absolute top-1/2 ml-2.5 -translate-y-1/2 bg-panel px-1 text-sm whitespace-nowrap"
        style={{ left: `${to}%` }}
      >
        <Ends task={task} />
      </span>
    </>
  );
}
