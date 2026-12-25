import type { SystemKind } from '@sentineldesk/contracts';
import { cn } from '@/lib/cn';

type Shape = 'project' | 'task' | 'finding' | SystemKind;

/** The body is filled with glass. The lines are drawn on top of it. */
const shapes: Record<Shape, { body: string; lines: string }> = {
  project: { body: 'M15 15l9 3 4 5 21 7v21l-34-11z', lines: 'M19 11l30 10v5M15 24l34 11' },
  task: { body: 'M17 11l30 10v29L17 40z', lines: 'M23 27l5 7 10-7M24 19l16 5.3' },
  finding: { body: 'M32 5l14 21-14 24-14-24z', lines: 'M18 26l14 6 14-6M32 5v45' },
  web: {
    body: 'M13 11l38 9v24l-38-9z',
    lines: 'M13 18l38 9M32 40v9M24 47l16 4M17 15.5h.1M21 16.5h.1',
  },
  api: {
    body: 'M32 5l15 7v32l-15 7-15-7V12z',
    lines: 'M17 12l15 7 15-7M32 19v32M20.5 21l8 3.7M20.5 27l8 3.7M20.5 33l8 3.7',
  },
  service: {
    body: 'M13 11l38 9v26l-38-9z',
    lines: 'M20 19l24 5.7M20 26l24 5.7M20 33l24 5.7M27 18.5v5M37 28v5M25 32v5',
  },
  mobile: { body: 'M22 6l20 6v39l-20-6z', lines: 'M22 12l20 6M22 38l20 6M31 44.5l2 .6' },
  infrastructure: {
    body: 'M16 14v29c0 4 7 7 16 7s16-3 16-7V14c0-4-7-7-16-7s-16 3-16 7z',
    lines:
      'M16 14c0 4 7 7 16 7s16-3 16-7M16 24c0 4 7 7 16 7s16-3 16-7M16 34c0 4 7 7 16 7s16-3 16-7',
  },
  other: { body: 'M18 18l14-7 14 7v22l-14 9-14-9z', lines: 'M18 18l14 7 14-7M32 25v24' },
};

interface Props {
  shape: Shape;
  /** Sets the color, such as "text-blue", and the size. */
  className?: string;
}

/** A small glass object on a lit base, drawn at an angle. Decoration: the words are beside it. */
export function GlassIcon({ shape, className }: Props) {
  const { body, lines } = shapes[shape];
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 64 64"
      strokeWidth={1.5}
      strokeLinejoin="round"
      strokeLinecap="round"
      className={cn(
        'size-14 shrink-0 overflow-visible fill-none stroke-current drop-shadow-[0_0_6px_color-mix(in_srgb,currentColor_50%,transparent)] print:drop-shadow-none',
        className,
      )}
    >
      <ellipse cx="32" cy="51" rx="25" ry="9.5" opacity=".55" />
      <ellipse cx="32" cy="50" rx="18" ry="6.5" className="fill-current" fillOpacity=".25" />
      <path d={body} className="fill-navy" />
      <path d={body} className="fill-current" fillOpacity={shape === 'finding' ? 0.45 : 0.2} />
      <path d={lines} />
    </svg>
  );
}
