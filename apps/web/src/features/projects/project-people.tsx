import type { ProjectDetails } from '@sentineldesk/contracts';
import { ChevronDown } from 'lucide-react';
import { Avatar } from '@/components/avatar';
import { AvatarStack } from '@/components/avatar-stack';
import { NotActive } from '@/components/suspended';
import { withFormer } from '@/lib/lists';
import { count } from '@/lib/words';

/** Who can see the project, and why. */
export function ProjectPeople({ project }: { project: ProjectDetails }) {
  const { people, members, teams, lead } = project;
  const direct = new Set(members.map(({ id }) => id));
  const reason = (id: string) => {
    if (id === lead.id) return 'Project lead';
    return direct.has(id) ? 'Added directly' : 'Through a team, or as an admin';
  };
  return (
    <details className="group @container rounded-xl border border-line bg-panel">
      <summary className="flex min-h-13 cursor-pointer list-none items-center gap-3 rounded-xl px-5 py-3 font-medium [&::-webkit-details-marker]:hidden">
        <AvatarStack people={people} className="hidden @xs:flex" />
        <span className="flex-1">
          {count(people.length, 'person has', 'people have')} access
          {teams.length > 0 && `, with ${count(teams.length, 'team')}`}
        </span>
        <ChevronDown
          aria-hidden="true"
          className="size-5 text-soft transition-transform duration-fast group-open:rotate-180"
        />
      </summary>
      <div className="grid gap-4 border-t border-line px-5 py-4">
        <p className="wrap-anywhere">
          <span className="text-soft">Teams: </span>
          {teams.length ? teams.map(({ name }) => name).join(', ') : 'None'}
        </p>
        <ul
          aria-label="People with access"
          className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-x-4 gap-y-3"
        >
          {/* A suspended person has no access now, but comes back with it when restored. */}
          {withFormer(people, members).map(({ id, name, active }) => (
            <li key={id} className="flex items-center gap-3">
              <Avatar name={name} />
              <div className="min-w-0 leading-snug">
                <span className="font-medium wrap-anywhere">{name}</span>
                <span className="block text-sm text-soft">
                  {active ? reason(id) : <NotActive />}
                </span>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}
