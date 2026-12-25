'use client';

import type { Finding } from '@sentineldesk/contracts';
import { useInfiniteQuery } from '@tanstack/react-query';
import { CalendarX2, CircleDashed, Server } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Empty } from '@/components/empty';
import { Flag } from '@/components/flag';
import { GlassIcon } from '@/components/glass-icon';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { PauseButton } from '@/components/pause-button';
import { SeverityName, severityStyle } from '@/components/severity';
import { Button, buttonStyle } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { dayText } from '@/lib/days';
import { findingPath, findingsPath, projectPath, taskPath } from '@/lib/paths';
import { count, findingStatusName, sd, severityName } from '@/lib/words';
import { Chain } from '../findings/chain';
import { Due, NoTask } from '../findings/finding-parts';
import { FindingsHeader } from '../findings/findings-header';
import { findingsQuery } from '../findings/queries';
import { useOrganization } from '../shell/organization';
import { mapOf, nodeIds, type MapLine, type MapNode } from './layout';

/** More would be a wall of boxes. The list has all of them. */
const most = 100;

export function FindingMap() {
  const { slug: org } = useOrganization();
  const wanted = Number(useSearchParams().get('finding')) || undefined;
  const query = useInfiniteQuery(findingsQuery(org, { open: 'true', limit: most }));
  const { data: found } = query;
  const [chosen, setChosen] = useState(wanted ? `finding ${wanted}` : undefined);
  const missing = wanted && found && !found.some(({ number }) => number === wanted);

  return (
    <div className="grid grid-cols-1 gap-6">
      <FindingsHeader current="map" />
      {missing && (
        <p className="rounded-xl border border-field bg-navy px-5 py-4">
          {sd(wanted)} is not on the map. The map shows open findings only.
        </p>
      )}
      {found ? (
        found.length ? (
          <div className="@container grid grid-cols-1 gap-4">
            {query.hasNextPage && (
              <p className="text-soft">
                These are the {most} most serious open findings. The{' '}
                <Link href={findingsPath(org)} className="text-blue underline">
                  list
                </Link>{' '}
                has all of them.
              </p>
            )}
            <div className="hidden gap-4 @3xl:grid">
              <Chosen findings={found} chosen={chosen} onClear={() => setChosen(undefined)} />
              <Drawing findings={found} chosen={chosen} onChoose={setChosen} />
              <details className="rounded-xl border border-line bg-panel">
                <summary className="flex min-h-13 cursor-pointer items-center px-5 font-medium">
                  The same as a list
                </summary>
                <div className="border-t border-line p-5">
                  <Outline findings={found} />
                </div>
              </details>
            </div>
            <div className="@3xl:hidden">
              <Outline findings={found} wanted={wanted} />
            </div>
          </div>
        ) : (
          <Empty title="No open findings">
            The map shows how open findings, the tasks that fix them and the systems they are in
            belong together.
          </Empty>
        )
      ) : query.isError ? (
        <LoadProblem failure={query.error} retry={query.refetch} />
      ) : (
        <Loading what="Loading the map" />
      )}
    </div>
  );
}

interface Chosen {
  findings: Finding[];
  chosen: string | undefined;
}

/** What the chosen box is, with the way to its page. */
function Chosen({ findings, chosen, onClear }: Chosen & { onClear: () => void }) {
  const { slug: org } = useOrganization();
  const through = findings.filter((finding) =>
    Object.values(nodeIds(finding)).some((id) => id === chosen),
  );
  const first = through[0];
  if (!chosen || !first)
    return (
      <p role="status" className="text-soft">
        Choose a box to see what it belongs to. A dashed line means that a finding is due before its
        task ends.
      </p>
    );
  const kind = chosen.split(' ')[0];
  const page =
    kind === 'project' && first.task
      ? { name: first.task.project.name, href: projectPath(org, first.task.project.slug) }
      : kind === 'task' && first.task
        ? { name: first.task.title, href: taskPath(org, first.task.id) }
        : kind === 'system'
          ? { name: first.system.name }
          : { name: `${sd(first.number)} ${first.title}`, href: findingPath(org, first.number) };
  const single = kind === 'finding' || kind === 'none' || kind === 'hidden';

  return (
    <section aria-label="Chosen" className="lit grid grid-cols-1 gap-4 rounded-xl p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div role="status" className="min-w-0 flex-[1_1_18rem]">
          <h2 className="text-xl wrap-anywhere">{page.name}</h2>
          {single ? (
            <p className="mt-1 flex flex-wrap gap-x-5">
              <SeverityName severity={first.severity} />
              <span className="flex gap-1.5">
                Due <Due finding={first} />
              </span>
            </p>
          ) : (
            <p className="mt-1 text-soft">{count(through.length, 'open finding')} on this map</p>
          )}
        </div>
        <div className="flex gap-3">
          <Button look="plain" onClick={onClear}>
            Clear
          </Button>
          {page.href && (
            <Link href={page.href} className={buttonStyle({ look: 'quiet' })}>
              Open
            </Link>
          )}
        </div>
      </div>
      {single && <Chain finding={first} />}
    </section>
  );
}

/** In pixels. Every box has the same height, so that a line knows where to go. */
const step = 82;
const height = 70;
const columns = ['Projects', 'Tasks', 'Findings', 'Systems'];
/** In percent of the width. The lines to the systems cross, so there is more room before them. */
const left = [0, 25, 50.5, 80];
const wide = [20, 20.5, 22.5, 20];

function Drawing({ findings, chosen, onChoose }: Chosen & { onChoose: (id?: string) => void }) {
  const { nodes, lines, rows } = useMemo(() => mapOf(findings), [findings]);
  const systems = nodes.filter(({ column }) => column === 3).length;
  const total = Math.max(rows, systems) * step;
  const y = (node: MapNode) => (node.row + 0.5) * step;
  // Everything on the way of a chosen box is lit, and the rest steps back.
  const lit = useMemo(() => {
    const numbers = nodes.find(({ id }) => id === chosen)?.findings.map(({ number }) => number);
    return numbers && new Set(numbers);
  }, [nodes, chosen]);
  const isLit = (through: Finding[]) => lit && through.some(({ number }) => lit.has(number));

  // Someone who came for one finding should not have to look for it.
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    frame.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' });
  }, []);

  // The lines are drawn in pixels, so that arrows and lights keep their shape.
  const field = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => setWidth(entry!.contentRect.width));
    watch.observe(field.current!);
    return () => watch.disconnect();
  }, []);
  const [paused, setPaused] = useState(false);
  const moving = findings.some(isUnderWay);

  return (
    <div
      ref={frame}
      role="group"
      aria-label="Map"
      className="rounded-xl border border-line bg-panel p-5"
    >
      {moving && (
        <div className="-mt-2 mb-2 flex items-center justify-between gap-4 text-sm text-soft motion-reduce:hidden">
          <p>A moving light means that someone is working on the fix or testing it.</p>
          <PauseButton paused={paused} onChange={setPaused} className="-mr-3 shrink-0" />
        </div>
      )}
      <div className="relative h-8 text-sm text-soft">
        {columns.map((name, column) => (
          <span key={name} className="absolute" style={{ left: `${left[column]}%` }}>
            {name}
          </span>
        ))}
      </div>
      <div ref={field} className="relative" style={{ height: total }}>
        <svg aria-hidden="true" className="absolute inset-0 size-full">
          {width > 0 &&
            lines.map((line) => (
              <Line
                key={line.id}
                line={line}
                from={[
                  ((left[line.from.column]! + wide[line.from.column]!) / 100) * width,
                  y(line.from),
                ]}
                to={[(left[line.to.column]! / 100) * width, y(line.to)]}
                on={isLit(line.findings)}
                moving={!paused && line.findings.some(isUnderWay)}
              />
            ))}
        </svg>
        {nodes.map((node) => (
          <Box
            key={node.id}
            node={node}
            chosen={node.id === chosen}
            faded={Boolean(lit) && !isLit(node.findings)}
            style={{
              left: `${left[node.column]}%`,
              width: `${wide[node.column]}%`,
              top: y(node) - height / 2,
              height,
            }}
            onChoose={() => onChoose(node.id === chosen ? undefined : node.id)}
          />
        ))}
      </div>
    </div>
  );
}

const isUnderWay = ({ status }: Finding) => status === 'in_progress' || status === 'retest';

interface LineProps {
  line: MapLine;
  from: [x: number, y: number];
  to: [x: number, y: number];
  /** Undefined while nothing is chosen. */
  on: boolean | undefined;
  moving: boolean;
}

/** In the color of what it leads to, with an arrow. */
function Line({ line, from: [x1, y1], to: [x2, y2], on, moving }: LineProps) {
  const end = x2 - 8;
  const bend = (x1 + end) / 2;
  const way = `M${x1} ${y1}C${bend} ${y1} ${bend} ${y2} ${end} ${y2}`;
  return (
    <g
      className={cn(
        'transition-opacity duration-150',
        line.to.column === 1
          ? 'text-blue'
          : line.to.column === 2
            ? severityStyle[line.findings[0]!.severity]
            : 'text-violet',
        on === false ? 'opacity-15' : !on && 'opacity-75',
      )}
    >
      <path
        d={way}
        strokeDasharray={line.conflict ? '5 5' : undefined}
        strokeWidth={on ? 2.5 : 1.5}
        className="fill-none stroke-current"
      />
      <path
        d={`M${end - 1} ${y2 - 5}L${x2 - 1} ${y2}L${end - 1} ${y2 + 5}z`}
        className="fill-current"
      />
      {moving && on !== false && (
        <circle r="3" className="fill-ink motion-reduce:hidden">
          <animateMotion dur="3.6s" repeatCount="indefinite" path={way} />
        </circle>
      )}
    </g>
  );
}

interface BoxProps {
  node: MapNode;
  chosen: boolean;
  faded: boolean;
  style: object;
  onChoose: () => void;
}

function Box({ node, chosen, faded, style, onChoose }: BoxProps) {
  const { name, shape, color, says, note } = faceOf(node);
  return (
    <button
      type="button"
      aria-pressed={chosen}
      title={name}
      onClick={onChoose}
      style={style}
      className={cn(
        'absolute flex items-center gap-2 rounded-xl border border-transparent pr-2 pl-1 text-left text-sm leading-tight transition duration-150 hover:border-field hover:bg-navy aria-pressed:border-blue aria-pressed:bg-navy @5xl:gap-3',
        faded && 'opacity-35',
      )}
    >
      <GlassIcon shape={shape} className={cn('size-9 @5xl:size-12', color)} />
      <span className="min-w-0">
        <span className="line-clamp-2 font-medium wrap-anywhere">
          {says && <span className="sr-only">{says}: </span>}
          {name}
        </span>
        {note && <span className="mt-0.5 block truncate text-xs text-soft">{note}</span>}
      </span>
    </button>
  );
}

interface Face {
  name: string;
  shape: ComponentProps<typeof GlassIcon>['shape'];
  color: string;
  says?: string;
  note?: ReactNode;
}

function faceOf({ column, findings }: MapNode): Face {
  const { task, planned, system, title, severity, number, status, daysShort } = findings[0]!;
  // Not "open findings": the map has at most 100, and only those the reader can see.
  const here = `${count(findings.length, 'finding')} here`;
  switch (column) {
    case 0:
      return {
        name: task!.project.name,
        shape: 'project',
        color: 'text-blue',
        says: 'Project',
        note: here,
      };
    case 1:
      return task
        ? {
            name: task.title,
            shape: 'task',
            color: 'text-blue',
            says: 'Task',
            note:
              task.status === 'done'
                ? 'Done'
                : `${task.late ? 'Late, ended' : 'Ends'} ${dayText(task.endsOn)}`,
          }
        : {
            name: planned ? 'A task that you can’t see' : 'No task yet',
            shape: 'task',
            color: 'text-soft opacity-60',
          };
    case 2:
      return {
        name: `${sd(number)} ${title}`,
        shape: 'finding',
        color: severityStyle[severity],
        says: `${severityName[severity]} finding`,
        note: (
          <>
            {daysShort !== null && (
              <CalendarX2
                aria-label="Due before its task ends"
                className="mr-1 inline size-3.5 align-[-2px] text-ink"
              />
            )}
            {severityName[severity]}, {findingStatusName[status].toLowerCase()}
          </>
        ),
      };
    case 3:
      return {
        name: system.name,
        shape: system.kind,
        color: 'text-violet',
        says: 'System',
        note: here,
      };
  }
}

/** The same content in reading order: every project with its tasks, and their findings. */
function Outline({ findings, wanted }: { findings: Finding[]; wanted?: number }) {
  const { slug: org } = useOrganization();
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    list.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' });
  }, []);
  const projects = Map.groupBy(
    mapOf(findings)
      .nodes.filter(({ column }) => column === 2)
      .map((node) => node.findings[0]!),
    ({ task, planned }) => task?.project.slug ?? (planned ? '?' : ''),
  );
  return (
    <ul ref={list} className="grid grid-cols-1 gap-5">
      {[...projects].map(([slug, inProject]) => {
        const project = inProject[0]!.task?.project;
        const tasks = Map.groupBy(inProject, ({ task }) => task?.id);
        return (
          <li key={slug} className="grid grid-cols-1 gap-2">
            {project ? (
              <OutlineLink shape="project" href={projectPath(org, project.slug)}>
                {project.name}
              </OutlineLink>
            ) : slug ? (
              <Flag Icon={CircleDashed}>In projects that you can&apos;t see</Flag>
            ) : (
              <NoTask />
            )}
            <ul className="ml-2 grid grid-cols-1 gap-3 border-l border-field pl-4">
              {[...tasks].map(([id, ofTask]) => (
                <li key={id ?? ''} className="grid grid-cols-1 gap-1">
                  {id && (
                    <OutlineLink shape="task" href={taskPath(org, id)}>
                      {ofTask[0]!.task!.title}
                    </OutlineLink>
                  )}
                  <ul className={cn('grid grid-cols-1', id && 'ml-2 border-l border-field pl-4')}>
                    {ofTask.map((finding) => (
                      <li
                        key={finding.number}
                        aria-current={finding.number === wanted || undefined}
                        className="flex items-start gap-2.5 rounded-lg py-1.5 aria-[current]:bg-navy aria-[current]:px-3"
                      >
                        <GlassIcon
                          shape="finding"
                          className={cn('mt-1 size-10', severityStyle[finding.severity])}
                        />
                        <div className="min-w-0">
                          <SeverityName severity={finding.severity} className="text-sm" />
                          <Link
                            href={findingPath(org, finding.number)}
                            className="flex min-h-11 items-center font-medium wrap-anywhere hover:text-blue hover:underline"
                          >
                            {sd(finding.number)} {finding.title}
                          </Link>
                          <div className="flex flex-wrap gap-x-4 text-sm">
                            <span className="flex items-center gap-1.5 wrap-anywhere">
                              <Server aria-hidden="true" className="size-4 shrink-0 text-violet" />
                              {finding.system.name}
                            </span>
                            <span className="flex gap-1.5">
                              <span className="text-soft">Due</span> <Due finding={finding} />
                            </span>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </li>
        );
      })}
    </ul>
  );
}

interface OutlineLinkProps {
  shape: Face['shape'];
  href: string;
  children: string;
}

const OutlineLink = ({ shape, href, children }: OutlineLinkProps) => (
  <Link
    href={href}
    className="flex min-h-11 items-center gap-2.5 font-medium wrap-anywhere hover:text-blue hover:underline"
  >
    <GlassIcon shape={shape} className="size-10 text-blue" />
    {children}
  </Link>
);
