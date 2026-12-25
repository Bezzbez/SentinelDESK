import type { SystemKind } from '@sentineldesk/contracts';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type GlassShape = 'project' | 'task' | 'finding' | SystemKind;

/** Each side of the glass, with how much light falls on it. The edges are drawn on top. */
interface Glass {
  sides: readonly (readonly [path: string, light: number])[];
  edges: string;
}

/** A thin upright slab: its front, its right side and its top. */
const slab = (front: string, side: string, top: string, edges: string): Glass => ({
  sides: [
    [front, 0.24],
    [side, 0.1],
    [top, 0.6],
  ],
  edges,
});
const screen = (edges: string) =>
  slab('M11 13l35 8.5v24L11 37z', 'M46 21.5l6-3v24l-6 3z', 'M11 13l6-3 35 8.5-6 3z', edges);

const shapes: Record<GlassShape, Glass> = {
  project: {
    sides: [
      ['M20 9l8 2.7 3 4 20 6.7v22L20 34z', 0.14],
      ['M18 16l28 9.3v18L18 34z', 0.5],
      ['M12 21l33 11v19.5L12 40.5z', 0.32],
    ],
    edges: 'M17 28l12 4',
  },
  task: slab(
    'M16 12l28 9.5v29L16 41z',
    'M44 21.5l6-3v29l-6 3z',
    'M16 12l6-3 28 9.5-6 3z',
    'M22 30l5.5 7.5L38 30M23 21.5l14 4.8',
  ),
  finding: {
    sides: [
      ['M32 3L17 25l15 7z', 0.72],
      ['M32 3l15 22-15 7z', 0.4],
      ['M17 25l15 7v20z', 0.3],
      ['M47 25l-15 7v20z', 0.14],
    ],
    edges: '',
  },
  web: screen('M11 19.5L46 28M15 17.3h.1M19 18.3h.1M17 28l14 3.4M17 33.5l9 2.2'),
  api: {
    sides: [
      ['M17 12l15 7v33l-15-7z', 0.34],
      ['M47 12l-15 7v33l15-7z', 0.13],
      ['M32 5l15 7-15 7-15-7z', 0.66],
    ],
    edges: 'M20.5 21l8 3.7M20.5 27.5l8 3.7M20.5 34l8 3.7M37 43.5h.1M42 41.2h.1',
  },
  service: screen('M18 21l21 5.1M18 27.5l21 5.1M18 34l21 5.1M24 20v5M33 29v5M22 32.5v5'),
  mobile: slab(
    'M20 8l19 6v38l-19-6z',
    'M39 14l5-2.5v38L39 52z',
    'M20 8l5-2.5 19 6-5 2.5z',
    'M20 14l19 6M20 40l19 6M29 46.3l1.5.5',
  ),
  infrastructure: {
    sides: [
      ['M16 14v29c0 4 7 7 16 7s16-3 16-7V14c0 4-7 7-16 7s-16-3-16-7z', 0.18],
      ['M16 14v29c0 3 4 5.5 10 6.5v-29c-6-1-10-3.5-10-6.5z', 0.26],
      ['M32 7c9 0 16 3 16 7s-7 7-16 7-16-3-16-7 7-7 16-7z', 0.62],
    ],
    edges: 'M16 24c0 4 7 7 16 7s16-3 16-7M16 34c0 4 7 7 16 7s16-3 16-7',
  },
  other: {
    sides: [
      ['M17 17l15 7v27l-15-7z', 0.34],
      ['M47 17l-15 7v27l15-7z', 0.13],
      ['M32 10l15 7-15 7-15-7z', 0.66],
    ],
    edges: '',
  },
};

const base = (
  <>
    <ellipse cx="32" cy="52" rx="25" ry="8.5" className="glass-ring" opacity=".5" />
    <ellipse cx="32" cy="51" rx="17" ry="5.5" className="fill-current" fillOpacity=".3" />
  </>
);
const draw = ({ sides, edges }: Glass) => (
  <g className="glass-body">
    {/* Not see-through, so that the base does not shine through the glass. */}
    <path d={sides.map(([path]) => path).join('')} className="fill-panel stroke-none" />
    {sides.map(([path, light]) => (
      <path key={path} d={path} className="fill-current" fillOpacity={light} />
    ))}
    {edges && <path d={edges} className="stroke-ink" strokeOpacity=".75" strokeWidth={1.75} />}
  </g>
);
// Made once: the map shows hundreds of them.
const drawings = Object.fromEntries(
  Object.entries(shapes).map(([shape, glass]) => [shape, draw(glass)]),
) as Record<GlassShape, ReactNode>;

interface Props {
  shape: GlassShape;
  /** The ring around the base spreads three times, for the one thing that is urgent. */
  urgent?: boolean;
  /** Sets the color, such as "text-blue", and the size. */
  className?: string;
}

/**
 * A small glass object over a lit base, seen at an angle. Decoration: the words are beside it.
 * The glow is a gradient, because a blur filter on every icon made the map slow.
 */
export function GlassIcon({ shape, urgent, className }: Props) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 64 64"
      strokeWidth={1.25}
      strokeLinejoin="round"
      strokeLinecap="round"
      className={cn('glass-icon size-14 shrink-0 fill-none stroke-current', className)}
    >
      {urgent && (
        <ellipse cx="32" cy="52" rx="25" ry="8.5" className="glass-alarm" strokeWidth={2} />
      )}
      {base}
      {drawings[shape]}
    </svg>
  );
}
