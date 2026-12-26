import { cn } from '@/lib/cn';
import { Avatar } from './avatar';

/** Classes, because the server sends no style attributes. The last one is for "+3". */
const fan = [
  '',
  'fan:translate-x-1.5',
  'fan:translate-x-3',
  'fan:translate-x-4.5',
  'fan:translate-x-6',
];
const most = fan.length - 1;

interface Props {
  people: { id: string; name: string }[];
  /** What it is, when the names are not written next to it: "Taking part". */
  label?: string;
  className?: string;
}

/**
 * The first people, one behind the other. They open like a fan when someone points at the `group`
 * around them or reaches it by keyboard, and each one shows its name under the mouse.
 */
export function AvatarStack({ people, label, className }: Props) {
  const more = people.length - most;
  return (
    <span
      role={label && 'img'}
      aria-label={label && `${label}: ${people.map(({ name }) => name).join(', ')}`}
      aria-hidden={label ? undefined : true}
      className={cn('mr-6 flex w-fit -space-x-2', className)}
    >
      {people.slice(0, most).map(({ id, name }, index) => (
        <span
          key={id}
          className={cn(
            'group/face relative transition-[translate] duration-normal ease-glide hover:z-10',
            fan[index],
          )}
        >
          <Avatar name={name} className="group-hover/face:border-blue" />
          <span className="pointer-events-none absolute bottom-full left-0 mb-1.5 w-max max-w-48 origin-bottom-left scale-95 truncate rounded-lg border border-line bg-navy px-2.5 py-1 text-sm font-medium opacity-0 transition-[opacity,scale] duration-fast group-hover/face:scale-100 group-hover/face:opacity-100">
            {name}
          </span>
        </span>
      ))}
      {more > 0 && (
        <span
          className={cn(
            'grid size-9 place-items-center rounded-full border border-field bg-line text-xs font-semibold transition-[translate] duration-normal ease-glide',
            fan[most],
          )}
        >
          +{more}
        </span>
      )}
    </span>
  );
}
