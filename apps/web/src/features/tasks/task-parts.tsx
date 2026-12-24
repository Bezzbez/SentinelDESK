import type { Task } from '@sentineldesk/contracts';
import { Late, NoAccess } from '@/components/flag';
import { dayText } from '@/lib/days';

export function Owner({ owner }: Pick<Task, 'owner'>) {
  return (
    <span className="wrap-anywhere">
      {owner.name}
      {!owner.active && (
        <span className="block text-sm">
          <NoAccess />
        </span>
      )}
    </span>
  );
}

export function Ends({ task: { endsOn, late } }: { task: Task }) {
  return (
    <span className="flex flex-wrap gap-x-3">
      <span className="whitespace-nowrap">{dayText(endsOn)}</span>
      {late && <Late />}
    </span>
  );
}
