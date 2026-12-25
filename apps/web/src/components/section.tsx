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
      className="grid gap-4 rounded-xl border border-line bg-panel p-5 sm:p-6"
    >
      <div className="grid gap-1">
        <h2 id={id} className="text-xl">
          {title}
        </h2>
        {about && <p className="max-w-prose text-soft">{about}</p>}
      </div>
      {children}
    </section>
  );
}
