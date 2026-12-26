import type { Finding } from '@sentineldesk/contracts';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { GlassIcon } from '@/components/glass-icon';
import { PauseButton } from '@/components/pause-button';
import { severityStyle } from '@/components/severity';
import { cn } from '@/lib/cn';
import { faceOf } from './faces';
import { mapOf, type MapLine, type MapNode } from './layout';
import { Light, wayOf, type Way } from './light';

/** In pixels. Every box has the same height, so that a line knows where to go. */
const step = 82;
const height = 70;
const columns = ['Projects', 'Tasks', 'Findings', 'Systems'];
/** In percent of the width. The lines to the systems cross, so there is more room before them. */
const left = [0, 25, 50.5, 80];
const wide = [20, 20.5, 22.5, 20];
/** Column after column arrives. Written out, because Tailwind only keeps classes that it finds. */
const arrives = ['after-0', 'after-60', 'after-120', 'after-180'];
const middle = (node: MapNode) => (node.row + 0.5) * step;

interface Props {
  findings: Finding[];
  chosen: string | undefined;
  /** Must stay the same function, because every box keeps it. */
  onChoose: (id: string) => void;
}

/** The findings whose way leads through this box. */
function numbersThrough(nodes: ReturnType<typeof mapOf>['nodes'], id: string | undefined) {
  const through = nodes.find((node) => node.id === id)?.findings;
  return through && new Set(through.map(({ number }) => number));
}

export function Drawing({ findings, chosen, onChoose }: Props) {
  const { nodes, lines, rows } = useMemo(() => mapOf(findings), [findings]);
  const systems = nodes.filter(({ column }) => column === 3).length;
  const total = Math.max(rows, systems) * step;
  const [near, setNear] = useState<string>();
  // Everything on the way of a chosen box is lit, and the rest steps back. Pointing at a box only
  // lights its lines.
  const lit = useMemo(() => numbersThrough(nodes, chosen), [nodes, chosen]);
  const glows = useMemo(() => numbersThrough(nodes, near), [nodes, near]);
  const meets = (some: Set<number> | undefined, through: Finding[]) =>
    some !== undefined && through.some(({ number }) => some.has(number));

  // Someone who came for one finding should not have to look for it.
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    frame.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' });
  }, []);

  // The lines are drawn in pixels, so that arrows and lights keep their shape.
  const field = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => setWidth(entry!.contentRect.width));
    watch.observe(field.current!);
    return () => watch.disconnect();
  }, []);
  const ways = useMemo(
    () =>
      lines.map((line) =>
        wayOf(
          ((left[line.from.column]! + wide[line.from.column]!) / 100) * width,
          middle(line.from),
          (left[line.to.column]! / 100) * width,
          middle(line.to),
        ),
      ),
    [lines, width],
  );
  const [paused, setPaused] = useState(false);

  return (
    <div
      ref={frame}
      role="group"
      aria-label="Map"
      className="rounded-xl border border-line bg-panel p-5"
    >
      {findings.some(isUnderWay) && (
        <div className="-mt-2 mb-2 flex items-center justify-between gap-4 text-sm text-soft motion-reduce:hidden">
          <p>A moving light means that someone is working on the fix or testing it.</p>
          <PauseButton paused={paused} onChange={setPaused} className="-mr-3 shrink-0" />
        </div>
      )}
      <div className="relative h-8 text-sm text-soft">
        {columns.map((name, column) => (
          <span key={name} className="absolute" style={{ left: `${left[column]}%` }}>
            {name}
          </span>
        ))}
      </div>
      <div
        ref={field}
        className="relative"
        style={{ height: total }}
        onPointerLeave={() => setNear(undefined)}
      >
        {width > 0 && (
          <div aria-hidden="true" className="animate-rise after-240">
            <svg className="absolute inset-0 size-full">
              {lines.map((line, index) => (
                <Line
                  key={line.id}
                  line={line}
                  way={ways[index]!}
                  on={meets(lit ?? glows, line.findings)}
                  faded={lit !== undefined && !meets(lit, line.findings)}
                />
              ))}
            </svg>
            {lines.map(
              (line, index) =>
                line.findings.some(isUnderWay) && (
                  <Light
                    key={line.id}
                    way={ways[index]!}
                    turn={index}
                    paused={paused}
                    className={cn(colorOf(line), lit && !meets(lit, line.findings) && 'invisible')}
                  />
                ),
            )}
          </div>
        )}
        {nodes.map((node) => (
          <Box
            key={node.id}
            node={node}
            chosen={node.id === chosen}
            faded={lit !== undefined && !meets(lit, node.findings)}
            onChoose={onChoose}
            onNear={setNear}
          />
        ))}
      </div>
    </div>
  );
}

const isUnderWay = ({ status }: Finding) => status === 'in_progress' || status === 'retest';

/** The color of what a line leads to. */
const colorOf = ({ to, findings }: MapLine) =>
  to.column === 1
    ? 'text-blue'
    : to.column === 2
      ? severityStyle[findings[0]!.severity]
      : 'text-violet';

interface LineProps {
  line: MapLine;
  way: Way;
  on: boolean;
  faded: boolean;
}

const Line = memo(function Line({ line, way, on, faded }: LineProps) {
  const { x1, y1, x2, y2, bend } = way;
  return (
    <g
      className={cn(
        'transition-opacity duration-normal',
        colorOf(line),
        faded ? 'opacity-15' : on ? 'opacity-100' : 'opacity-60',
      )}
    >
      <path
        d={`M${x1} ${y1}C${bend} ${y1} ${bend} ${y2} ${x2} ${y2}`}
        strokeDasharray={line.conflict ? '5 5' : undefined}
        strokeWidth={on ? 2.5 : 1.5}
        className="fill-none stroke-current"
      />
      <path d={`M${x2 - 1} ${y2 - 5}l8 5l-8 5z`} className="fill-current" />
    </g>
  );
});

interface BoxProps {
  node: MapNode;
  chosen: boolean;
  faded: boolean;
  onChoose: (id: string) => void;
  onNear: (id: string | undefined) => void;
}

/** What is out of sight is not drawn, which matters with a hundred findings. */
const Box = memo(function Box({ node, chosen, faded, onChoose, onNear }: BoxProps) {
  const { name, shape, color, says, note } = faceOf(node);
  const { id, column } = node;
  return (
    <button
      type="button"
      aria-pressed={chosen}
      title={name}
      onClick={() => onChoose(id)}
      onPointerEnter={() => onNear(id)}
      onFocus={() => onNear(id)}
      onBlur={() => onNear(undefined)}
      style={{
        left: `${left[column]}%`,
        width: `${wide[column]}%`,
        top: middle(node) - height / 2,
        height,
      }}
      className={cn(
        'group animate-rise absolute flex items-center gap-2 rounded-xl border border-transparent pr-2 pl-1 text-left text-sm leading-tight transition-[opacity,background-color,border-color] duration-normal [content-visibility:auto] hover:border-field hover:bg-navy aria-pressed:border-blue aria-pressed:bg-navy @5xl:gap-3',
        arrives[column],
        faded && 'opacity-35',
      )}
    >
      <GlassIcon
        shape={shape}
        urgent={column === 2 && node.findings[0]!.severity === 'critical'}
        className={cn('size-9 @5xl:size-13', color)}
      />
      <span className="min-w-0">
        <span className="line-clamp-2 font-medium wrap-anywhere">
          {says && <span className="sr-only">{says}: </span>}
          {name}
        </span>
        {note && <span className="mt-0.5 block truncate text-xs text-soft">{note}</span>}
      </span>
    </button>
  );
});
