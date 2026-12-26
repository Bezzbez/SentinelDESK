import type { Project } from '@sentineldesk/contracts';
import Link from 'next/link';
import { GlassIcon } from '@/components/glass-icon';
import { Shared } from '@/components/page';
import { cn } from '@/lib/cn';
import { projectPath } from '@/lib/paths';
import { usePrepare } from '@/lib/use-prepare';
import { useOrganization } from '@/lib/organization';
import { ProjectFacts, ProjectState } from './facts';
import { projectQuery } from '@/queries/work';

export function ProjectCard({ project }: { project: Project }) {
  const { slug: org } = useOrganization();
  return (
    <li
      {...usePrepare(projectQuery(org, project.slug))}
      className="group relative flex flex-col gap-3 rounded-xl border border-line bg-linear-160 from-navy to-panel to-60% p-5 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-blue transition-[border-color,translate] duration-normal ease-glide hover:-translate-y-0.5 hover:border-field"
    >
      <div className="flex items-start justify-between gap-4">
        <h2 className="text-xl wrap-anywhere">
          {/* The link covers the card, and the card shows its focus. */}
          <Link
            href={projectPath(org, project.slug)}
            className="outline-none after:absolute after:inset-0 after:rounded-xl"
          >
            <Shared name={`project-${project.slug}`}>
              <span className="inline-block">{project.name}</span>
            </Shared>
          </Link>
        </h2>
        <GlassIcon
          shape="project"
          className={cn(
            '-mt-2 -mr-1 size-12',
            project.status === 'active' ? 'text-blue' : 'text-soft',
          )}
        />
      </div>
      {project.summary && <p className="line-clamp-3 wrap-anywhere text-soft">{project.summary}</p>}
      <ProjectState project={project} />
      <dl className="mt-auto grid grid-cols-2 gap-x-4 gap-y-3 pt-1 *:first:col-span-full">
        <ProjectFacts project={project} />
      </dl>
    </li>
  );
}
