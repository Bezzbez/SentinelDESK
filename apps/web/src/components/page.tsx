import { ViewTransition, type ReactNode } from 'react';

/**
 * Around every work page. On the way to another page the old one fades out while the new one
 * rises, and what both of them show glides over: see `Shared`. Browsers without view transitions,
 * the Back button and reduced motion simply show the new page.
 */
export function Page({ children }: { children: ReactNode }) {
  return (
    <ViewTransition exit="page-leaves" enter="page-arrives" default="none">
      {children}
    </ViewTransition>
  );
}

interface SharedProps {
  /** Only one thing with this name may be on a page. */
  name: string;
  /** One element. */
  children: ReactNode;
}

/** Something that two pages show. It glides from its place on one to its place on the other. */
export const Shared = ({ name, children }: SharedProps) => (
  <ViewTransition name={name} share="glide" default="none">
    {children}
  </ViewTransition>
);
