import type { Finding } from '@sentineldesk/contracts';
import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { GlassIcon } from '@/components/glass-icon';
import { severityStyle } from '@/components/severity';
import { cn } from '@/lib/cn';
import { findingPath, projectPath, taskPath } from '@/lib/paths';
import { sd, severityName, systemKindName } from '@/lib/words';
import { useOrganization } from '../shell/organization';

/**
 * Where a finding belongs: the project, the task that fixes it, the finding and the system. In a
 * row where there is room for it, and below each other elsewhere.
 */
export function Chain({ finding, here }: { finding: Finding; here?: boolean }) {
  const { slug: org } = useOrganization();
  const { task, planned, severity, number, title, system } = finding;
  return (
    <div className="@container">
      <ol
        aria-label="Where it belongs"
        className="grid grid-cols-1 gap-4 @2xl:grid-cols-4 @2xl:gap-7"
      >
        {task ? (
          <>
            <Node shape="project" kind="Project" href={projectPath(org, task.project.slug)}>
              {task.project.name}
            </Node>
            <Node shape="task" kind="Task" href={taskPath(org, task.id)}>
              {task.title}
            </Node>
          </>
        ) : (
          <Node shape="task" kind="Task" wide faint>
            {planned ? 'In a project that you can’t see' : 'No task yet'}
          </Node>
        )}
        <Node
          shape="finding"
          kind={`${severityName[severity]} finding`}
          color={severityStyle[severity]}
          href={here ? undefined : findingPath(org, number)}
        >
          {here ? sd(number) : title}
        </Node>
        <Node
          shape={system.kind}
          kind={`System, ${systemKindName[system.kind]}`}
          color="text-violet"
        >
          {system.name}
        </Node>
      </ol>
    </div>
  );
}

interface NodeProps {
  shape: ComponentProps<typeof GlassIcon>['shape'];
  kind: string;
  color?: string;
  href?: string;
  wide?: boolean;
  faint?: boolean;
  children: ReactNode;
}

function Node({ shape, kind, color = 'text-blue', href, wide, faint, children }: NodeProps) {
  return (
    <li
      className={cn(
        'group relative flex min-w-0 items-center gap-4 leading-snug @2xl:flex-col @2xl:items-start @2xl:gap-2',
        // The line that leads here from the one before, with an arrow where they are in a row.
        'not-first:before:absolute not-first:before:-top-3 not-first:before:left-7 not-first:before:h-2 not-first:before:border-l-2 not-first:before:border-blue/60',
        '@2xl:not-first:before:top-7 @2xl:not-first:before:-left-6 @2xl:not-first:before:h-0 @2xl:not-first:before:w-5 @2xl:not-first:before:border-t-2 @2xl:not-first:before:border-l-0',
        '@2xl:not-first:after:absolute @2xl:not-first:after:top-[1.5625rem] @2xl:not-first:after:-left-3 @2xl:not-first:after:size-2 @2xl:not-first:after:rotate-45 @2xl:not-first:after:border-t-2 @2xl:not-first:after:border-r-2 @2xl:not-first:after:border-blue/60',
        wide && '@2xl:col-span-2',
      )}
    >
      <GlassIcon
        shape={shape}
        className={cn(
          faint ? 'text-soft opacity-70' : color,
          href && 'transition-transform duration-150 group-hover:-translate-y-0.5',
        )}
      />
      <span className="min-w-0">
        <span className="block text-sm text-soft">{kind}</span>
        {href ? (
          <Link
            href={href}
            className="line-clamp-2 font-medium wrap-anywhere transition-colors duration-150 group-hover:text-blue before:absolute before:inset-0 before:rounded-lg"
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
