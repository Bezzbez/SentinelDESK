import type { Finding } from '@sentineldesk/contracts';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { GlassIcon, type GlassShape } from '@/components/glass-icon';
import { Shared } from '@/components/page';
import { severityStyle } from '@/components/severity';
import { cn } from '@/lib/cn';
import { findingPath, projectPath, taskPath } from '@/lib/paths';
import { sd, severityName, systemKindName } from '@/lib/words';
import { useOrganization } from '@/lib/organization';

interface Props {
  finding: Finding;
  /** On the finding's own page. */
  here?: boolean;
  /** For the first thing on the command center. */
  big?: boolean;
}

/**
 * Where a finding belongs: the project, the task that fixes it, the finding and the system. In a
 * row where there is room for it, and below each other elsewhere.
 */
export function Chain({ finding, here, big }: Props) {
  const { slug: org } = useOrganization();
  const { task, planned, severity, number, title, system } = finding;
  return (
    <Shared name={`chain-${number}`}>
      <div className="@container">
        <ol
          aria-label="Where it belongs"
          className="grid grid-cols-1 gap-4 @xl:grid-cols-4 @xl:gap-6"
        >
          {task ? (
            <>
              <Node
                big={big}
                at={0}
                shape="project"
                kind="Project"
                to="text-blue"
                href={projectPath(org, task.project.slug)}
              >
                {task.project.name}
              </Node>
              <Node
                big={big}
                at={1}
                shape="task"
                kind="Task"
                to={severityStyle[severity]}
                href={taskPath(org, task.id)}
              >
                {task.title}
              </Node>
            </>
          ) : (
            <Node big={big} at={1} shape="task" kind="Task" to={severityStyle[severity]} wide faint>
              {planned ? 'In a project that you can’t see' : 'No task yet'}
            </Node>
          )}
          <Node
            big={big}
            at={2}
            urgent={severity === 'critical' && finding.status !== 'closed'}
            shape="finding"
            to="text-violet"
            kind={`${severityName[severity]} finding`}
            color={severityStyle[severity]}
            href={here ? undefined : findingPath(org, number)}
          >
            {here ? sd(number) : title}
          </Node>
          <Node
            big={big}
            at={3}
            shape={system.kind}
            kind={`System, ${systemKindName[system.kind]}`}
            color="text-violet"
          >
            {system.name}
          </Node>
        </ol>
      </div>
    </Shared>
  );
}

interface NodeProps {
  shape: GlassShape;
  /** Its place in the row. They arrive one after the other. */
  at: 0 | 1 | 2 | 3;
  kind: string;
  color?: string;
  /** The color of what comes next. */
  to?: string;
  href?: string;
  wide?: boolean;
  faint?: boolean;
  big?: boolean;
  urgent?: boolean;
  children: ReactNode;
}

/** Written out, because Tailwind only keeps classes that it finds in the code. */
const arrives = ['after-0', 'after-80', 'after-160', 'after-240'] as const;

function Node({
  shape,
  at,
  kind,
  color = 'text-blue',
  to,
  href,
  wide,
  faint,
  big,
  urgent,
  children,
}: NodeProps) {
  return (
    <li
      className={cn(
        'group relative flex min-w-0 items-center gap-4 leading-snug @xl:flex-col @xl:items-start @xl:gap-2',
        wide && '@xl:col-span-2',
      )}
    >
      <span className={cn('animate-land', arrives[at], faint ? 'text-soft opacity-70' : color)}>
        <GlassIcon
          shape={shape}
          urgent={urgent}
          className={cn(big && '@xl:size-26 @2xl:size-32')}
        />
      </span>
      {to && <Beam to={to} big={big} at={at} />}
      <span className="min-w-0">
        <span className="block text-sm text-soft">{kind}</span>
        {href ? (
          <Link
            href={href}
            className="line-clamp-2 min-h-6 font-medium wrap-anywhere transition-colors duration-fast group-hover:text-blue before:absolute before:inset-0 before:rounded-lg"
          >
            {children}
          </Link>
        ) : (
          <span className={cn('line-clamp-2 wrap-anywhere', faint ? 'text-soft' : 'font-medium')}>
            {children}
          </span>
        )}
      </span>
    </li>
  );
}

/** Leads to what comes next, in its color: to the right in a row, and down in a column. */
function Beam({ to, big, at }: { to: string; big?: boolean; at: number }) {
  const delay = arrives[at as 0 | 1 | 2 | 3];
  return (
    <span
      aria-hidden="true"
      className={cn(
        'absolute top-full left-7 h-4 w-0.5 -translate-x-1/2 @xl:top-7 @xl:-right-5 @xl:h-0.5 @xl:w-auto @xl:translate-x-0',
        big ? '@xl:top-13 @xl:left-28 @2xl:top-16 @2xl:left-33' : '@xl:left-16',
        to,
      )}
    >
      <span className="absolute inset-0 overflow-hidden rounded-full bg-linear-to-b from-blue/30 to-current @xl:bg-linear-to-r">
        <span
          className={cn(
            'animate-beam-down @xl:animate-beam @xl:group-hover:animate-beam-again absolute inset-0 bg-linear-to-b from-transparent via-ink to-transparent motion-reduce:hidden @xl:bg-linear-to-r print:hidden',
            delay,
          )}
        />
      </span>
      <span className="absolute top-1/2 -right-px hidden size-2 -translate-y-1/2 rotate-45 border-t-2 border-r-2 border-current @xl:block" />
    </span>
  );
}
