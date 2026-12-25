'use client';

import type { Finding } from '@sentineldesk/contracts';
import { useInfiniteQuery } from '@tanstack/react-query';
import {
  CalendarX2,
  CircleDashed,
  Folder,
  ListChecks,
  Server,
  ShieldAlert,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Empty } from '@/components/empty';
import { Flag } from '@/components/flag';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { SeverityName, severityStyle } from '@/components/severity';
import { Button, buttonStyle } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { findingPath, findingsPath, projectPath, taskPath } from '@/lib/paths';
import { count, sd, severityName } from '@/lib/words';
import { Chain } from '../findings/chain';
import { Due, NoTask } from '../findings/finding-parts';
import { FindingsHeader } from '../findings/findings-header';
import { findingsQuery } from '../findings/queries';
import { useOrganization } from '../shell/organization';
import { mapOf, nodeIds, type MapNode } from './layout';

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
const step = 64;
const height = 52;
const columns = ['Projects', 'Tasks', 'Findings', 'Systems'];
/** In percent of the width: where a column starts, and how wide its boxes are. */
const left = (column: number) => column * 26.2;
const wide = 21.4;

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

  return (
    <div
      ref={frame}
      role="group"
      aria-label="Map"
      className="rounded-xl border border-line bg-panel p-5"
    >
      <div className="relative h-8 text-sm text-soft">
        {columns.map((name, column) => (
          <span key={name} className="absolute" style={{ left: `${left(column)}%` }}>
            {name}
          </span>
        ))}
      </div>
      <div className="relative" style={{ height: total }}>
        <svg
          aria-hidden="true"
          viewBox={`0 0 100 ${total}`}
          preserveAspectRatio="none"
          className="absolute inset-0 size-full"
        >
          {lines.map(({ id, from, to, findings: through, conflict }) => {
            const [x1, x2] = [left(from.column) + wide, left(to.column)];
            const bend = (x1 + x2) / 2;
            const on = isLit(through);
            return (
              <path
                key={id}
                d={`M${x1} ${y(from)}C${bend} ${y(from)} ${bend} ${y(to)} ${x2} ${y(to)}`}
                vectorEffect="non-scaling-stroke"
                strokeDasharray={conflict ? '5 5' : undefined}
                className={cn(
                  'fill-none transition-[stroke,opacity] duration-150',
                  conflict ? 'stroke-ink' : on ? 'stroke-blue' : 'stroke-field',
                  lit && !on && 'opacity-25',
                )}
                strokeWidth={on ? 2.5 : 1.5}
              />
            );
          })}
        </svg>
        {nodes.map((node) => (
          <Box
            key={node.id}
            node={node}
            chosen={node.id === chosen}
            faded={Boolean(lit) && !isLit(node.findings)}
            style={{
              left: `${left(node.column)}%`,
              width: `${wide}%`,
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

interface BoxProps {
  node: MapNode;
  chosen: boolean;
  faded: boolean;
  style: object;
  onChoose: () => void;
}

function Box({ node, chosen, faded, style, onChoose }: BoxProps) {
  const { name, Icon, color, says } = faceOf(node);
  return (
    <button
      type="button"
      aria-pressed={chosen}
      title={name}
      onClick={onChoose}
      style={style}
      className={cn(
        'absolute flex items-center gap-2 rounded-lg border bg-navy px-2.5 text-left text-sm leading-tight transition duration-150 hover:border-blue aria-pressed:border-blue aria-pressed:bg-line',
        node.id.startsWith('none') || node.id.startsWith('hidden')
          ? 'border-dashed border-field'
          : 'border-line',
        faded && 'opacity-40',
      )}
    >
      <Icon aria-hidden="true" strokeWidth={1.75} className={cn('size-4 shrink-0', color)} />
      <span className="line-clamp-2 min-w-0 wrap-anywhere">
        {says && <span className="sr-only">{says}: </span>}
        {name}
      </span>
      {node.column === 2 && node.findings[0]!.daysShort !== null && (
        <CalendarX2 aria-label="Due before its task ends" className="ml-auto size-4 shrink-0" />
      )}
    </button>
  );
}

function faceOf(node: MapNode): { name: string; Icon: LucideIcon; color: string; says?: string } {
  const { task, planned, system, title, severity, number } = node.findings[0]!;
  switch (node.column) {
    case 0:
      return { name: task!.project.name, Icon: Folder, color: 'text-blue', says: 'Project' };
    case 1:
      return task
        ? { name: task.title, Icon: ListChecks, color: 'text-blue', says: 'Task' }
        : {
            name: planned ? 'A task that you can’t see' : 'No task yet',
            Icon: CircleDashed,
            color: 'text-soft',
          };
    case 2:
      return {
        name: `${sd(number)} ${title}`,
        Icon: ShieldAlert,
        color: severityStyle[severity],
        says: `${severityName[severity]} finding`,
      };
    case 3:
      return { name: system.name, Icon: Server, color: 'text-violet', says: 'System' };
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
              <OutlineLink Icon={Folder} href={projectPath(org, project.slug)}>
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
                    <OutlineLink Icon={ListChecks} href={taskPath(org, id)}>
                      {ofTask[0]!.task!.title}
                    </OutlineLink>
                  )}
                  <ul className={cn('grid grid-cols-1', id && 'ml-2 border-l border-field pl-4')}>
                    {ofTask.map((finding) => (
                      <li
                        key={finding.number}
                        aria-current={finding.number === wanted || undefined}
                        className="rounded-lg py-1.5 aria-[current]:bg-navy aria-[current]:px-3"
                      >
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
  Icon: LucideIcon;
  href: string;
  children: string;
}

const OutlineLink = ({ Icon, href, children }: OutlineLinkProps) => (
  <Link
    href={href}
    className="flex min-h-11 items-center gap-2.5 font-medium wrap-anywhere hover:text-blue hover:underline"
  >
    <Icon aria-hidden="true" strokeWidth={1.75} className="size-5 shrink-0 text-blue" />
    {children}
  </Link>
);
