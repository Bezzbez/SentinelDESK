import type { Finding } from '@sentineldesk/contracts';
import { Folder, ListChecks, Server, ShieldAlert, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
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
        className="grid grid-cols-1 gap-3 @2xl:grid-cols-4 @2xl:gap-6"
      >
        {task ? (
          <>
            <Node Icon={Folder} kind="Project" href={projectPath(org, task.project.slug)}>
              {task.project.name}
            </Node>
            <Node Icon={ListChecks} kind="Task" href={taskPath(org, task.id)}>
              {task.title}
            </Node>
          </>
        ) : (
          <Node Icon={ListChecks} kind="Task" wide faint>
            {planned ? 'In a project that you can’t see' : 'No task yet'}
          </Node>
        )}
        <Node
          Icon={ShieldAlert}
          kind={`${severityName[severity]} finding`}
          color={severityStyle[severity]}
          href={here ? undefined : findingPath(org, number)}
        >
          {here ? sd(number) : title}
        </Node>
        <Node Icon={Server} kind={`System, ${systemKindName[system.kind]}`} color="text-violet">
          {system.name}
        </Node>
      </ol>
    </div>
  );
}

interface NodeProps {
  Icon: LucideIcon;
  kind: string;
  color?: string;
  href?: string;
  wide?: boolean;
  faint?: boolean;
  children: ReactNode;
}

function Node({ Icon, kind, color = 'text-blue', href, wide, faint, children }: NodeProps) {
  return (
    <li
      className={cn(
        'relative flex min-w-0 items-start gap-3 rounded-lg border bg-bg/60 px-3.5 py-2.5 leading-snug transition-colors duration-150',
        // The line that leads here from the one before.
        'not-first:before:absolute not-first:before:-top-3 not-first:before:left-6 not-first:before:h-3 not-first:before:border-l not-first:before:border-field',
        '@2xl:not-first:before:top-1/2 @2xl:not-first:before:-left-6 @2xl:not-first:before:h-0 @2xl:not-first:before:w-6 @2xl:not-first:before:border-t @2xl:not-first:before:border-l-0',
        faint ? 'border-dashed border-field' : 'border-line',
        wide && '@2xl:col-span-2',
        href && 'focus-within:border-blue hover:border-field',
      )}
    >
      <Icon aria-hidden="true" strokeWidth={1.75} className={cn('mt-0.5 size-5 shrink-0', color)} />
      <span className="min-w-0">
        <span className="block text-sm text-soft">{kind}</span>
        {href ? (
          <Link
            href={href}
            className="line-clamp-2 font-medium wrap-anywhere after:absolute after:inset-0 after:rounded-lg"
          >
            {children}
          </Link>
        ) : (
          <span className="line-clamp-2 font-medium wrap-anywhere">{children}</span>
        )}
      </span>
    </li>
  );
}
