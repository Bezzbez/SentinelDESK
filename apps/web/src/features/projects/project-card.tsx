import type { Project } from '@sentineldesk/contracts';
import Link from 'next/link';
import { projectPath } from '@/lib/paths';
import { useOrganization } from '../shell/organization';
import { ProjectFacts, ProjectState } from './facts';

export function ProjectCard({ project }: { project: Project }) {
  const { slug: org } = useOrganization();
  return (
    <li className="relative flex flex-col gap-3 rounded-xl border border-line bg-linear-160 from-navy to-panel to-60% p-5 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-blue transition-colors duration-150 hover:border-field">
      <h2 className="text-xl wrap-anywhere">
        {/* The link covers the card, and the card shows its focus. */}
        <Link
          href={projectPath(org, project.slug)}
          className="outline-none after:absolute after:inset-0 after:rounded-xl"
        >
          {project.name}
        </Link>
      </h2>
      {project.summary && <p className="line-clamp-3 wrap-anywhere text-soft">{project.summary}</p>}
      <ProjectState project={project} />
      <dl className="mt-auto grid grid-cols-2 gap-x-4 gap-y-3 pt-1 *:first:col-span-full">
        <ProjectFacts project={project} />
      </dl>
    </li>
  );
}
