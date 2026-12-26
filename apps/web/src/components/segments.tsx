import Link from 'next/link';
import { Shared } from './page';

interface Props<Value extends string> {
  label: string;
  items: { value: Value; name: string; href: string }[];
  current: Value;
}

/** Switches between a few versions of a page. They are links, so each one has its own address. */
export function Segments<Value extends string>({ label, items, current }: Props<Value>) {
  return (
    <nav
      aria-label={label}
      className="flex w-fit max-w-full flex-wrap rounded-lg border border-field bg-bg"
    >
      {items.map(({ value, name, href }) => (
        <Link
          key={value}
          href={href}
          scroll={false}
          aria-current={value === current ? 'page' : undefined}
          className="relative flex min-h-11 items-center isolate rounded-[7px] px-4 font-medium max-sm:px-3 text-soft transition-colors duration-fast hover:text-ink aria-[current]:text-ink"
        >
          {value === current && (
            <Shared name={`chosen-${label.toLowerCase().replaceAll(' ', '-')}`}>
              <span aria-hidden="true" className="absolute inset-0 -z-10 rounded-[7px] bg-line" />
            </Shared>
          )}
          {name}
        </Link>
      ))}
    </nav>
  );
}
