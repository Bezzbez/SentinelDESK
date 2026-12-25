import type { Finding } from '@sentineldesk/contracts';
import { CircleDashed, Server } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { Flag } from '@/components/flag';
import { GlassIcon, type GlassShape } from '@/components/glass-icon';
import { SeverityName, severityStyle } from '@/components/severity';
import { cn } from '@/lib/cn';
import { findingPath, projectPath, taskPath } from '@/lib/paths';
import { sd } from '@/lib/words';
import { Due, NoTask } from '../findings/finding-parts';
import { useOrganization } from '@/lib/organization';
import { mapOf } from './layout';

/** The same content in reading order: every project with its tasks, and their findings. */
export function Outline({ findings, wanted }: { findings: Finding[]; wanted?: number }) {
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
    <ul ref={list} className="@container grid grid-cols-1 gap-5">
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
            <ul className="grid grid-cols-1 gap-3 border-l border-field pl-2 @xs:ml-2 @xs:pl-4">
              {[...tasks].map(([id, ofTask]) => (
                <li key={id ?? ''} className="grid grid-cols-1 gap-1">
                  {id && (
                    <OutlineLink shape="task" href={taskPath(org, id)}>
                      {ofTask[0]!.task!.title}
                    </OutlineLink>
                  )}
                  <ul
                    className={cn(
                      'grid grid-cols-1',
                      id && 'border-l border-field pl-2 @xs:ml-2 @xs:pl-4',
                    )}
                  >
                    {ofTask.map((finding) => (
                      <li
                        key={finding.number}
                        aria-current={finding.number === wanted || undefined}
                        className="group flex items-start gap-2.5 rounded-lg py-1.5 aria-[current]:bg-navy aria-[current]:px-3"
                      >
                        <GlassIcon
                          shape="finding"
                          className={cn(
                            'mt-1 size-10 @max-[15rem]:hidden',
                            severityStyle[finding.severity],
                          )}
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
                            <span className="flex flex-wrap gap-x-1.5">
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
  shape: GlassShape;
  href: string;
  children: string;
}

const OutlineLink = ({ shape, href, children }: OutlineLinkProps) => (
  <Link
    href={href}
    className="group flex min-h-11 items-center gap-2.5 font-medium wrap-anywhere hover:text-blue hover:underline"
  >
    <GlassIcon shape={shape} className="size-10 text-blue" />
    {children}
  </Link>
);
