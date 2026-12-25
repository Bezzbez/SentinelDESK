import { useId, type ReactNode } from 'react';

interface Props {
  title: string;
  about?: string;
  children: ReactNode;
}

export function Section({ title, about, children }: Props) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="grid grid-cols-1 gap-4 rounded-xl border border-line bg-panel p-[min(1.25rem,6vw)] sm:p-6"
    >
      <div className="grid grid-cols-1 gap-1">
        <h2 id={id} className="text-xl">
          {title}
        </h2>
        {about && <p className="max-w-prose text-soft">{about}</p>}
      </div>
      {children}
    </section>
  );
}
