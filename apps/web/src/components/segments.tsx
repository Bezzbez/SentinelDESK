import Link from 'next/link';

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
          className="flex min-h-11 items-center rounded-[7px] px-4 font-medium max-sm:px-3 text-soft transition-colors duration-150 hover:text-ink aria-[current]:bg-line aria-[current]:text-ink"
        >
          {name}
        </Link>
      ))}
    </nav>
  );
}
