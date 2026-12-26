'use client';

import { TaskStatus, type Task } from '@sentineldesk/contracts';
import { ArrowRightLeft, Ban, CircleArrowDown } from 'lucide-react';
import { li as MovingItem } from 'motion/react-m';
import Link from 'next/link';
import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { ChangingNumber } from '@/components/changing-number';
import { Glide } from '@/components/glide';
import { Button, buttonStyle } from '@/components/ui/button';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/ui/menu';
import { Problem } from '@/components/ui/notice';
import { taskPath } from '@/lib/paths';
import { cn } from '@/lib/cn';
import { priorityName, taskStatusName } from '@/lib/words';
import { useOrganization } from '@/lib/organization';
import { type Dragged, useCardDrag } from './card-drag';
import { canMove, movesFrom, useMoveTask } from './moves';
import { Ends, Owner, TaskFindings } from './task-parts';

/** Long columns start with this many cards. */
const firstCards = 20;
const cardId = (id: string) => `move-${id}`;
const columnId = (status: TaskStatus) => `column-${status}`;

/**
 * One column for each status. Cards move by dragging, or with a menu, which also works by keyboard
 * and with a screen reader.
 */
export function Board({ tasks }: { tasks: Task[] }) {
  const { move, moveAndWait, moving, problem } = useMoveTask();
  const moved = useRef<{ id: string; to: TaskStatus; dropped: boolean }>(null);
  const { board, dragged, onPointerDown } = useCardDrag((task, to) => {
    moved.current = { id: task.id, to, dropped: true };
    return moveAndWait({ task, to });
  });

  // A moved card is a new element in another column, so its focus has to follow by hand. This is
  // done before the card starts to glide, so that the page scrolls to where the card will be.
  useLayoutEffect(() => {
    if (!moved.current) return;
    const { id, to, dropped } = moved.current;
    if (tasks.find((task) => task.id === id)?.status !== to) return;
    moved.current = null;
    if (document.activeElement === document.body)
      (document.getElementById(cardId(id)) ?? document.getElementById(columnId(to)))?.focus({
        // Whoever dropped the card is already looking at its new column.
        preventScroll: dropped,
      });
  }, [tasks]);

  return (
    <div className="@container grid gap-4">
      <Problem>{problem}</Problem>
      <Glide>
        <div ref={board} className="grid items-start gap-4 @md:grid-cols-2 @2xl:grid-cols-4">
          {TaskStatus.options.map((status) => (
            <Column
              key={status}
              status={status}
              tasks={tasks.filter((task) => task.status === status)}
              board={tasks}
              moving={moving}
              dragged={dragged}
              onPointerDown={onPointerDown}
              onMove={(task, to) => {
                moved.current = { id: task.id, to, dropped: false };
                move({ task, to });
              }}
            />
          ))}
        </div>
      </Glide>
    </div>
  );
}

interface ColumnProps {
  status: TaskStatus;
  tasks: Task[];
  /** The tasks of all columns. Cards glide only when these change. */
  board: Task[];
  moving: string | undefined;
  dragged: Dragged | null;
  onPointerDown: (event: PointerEvent<HTMLElement>, task: Task) => void;
  onMove: (task: Task, to: TaskStatus) => void;
}

/** Never by color alone: columns that take the card have an arrow, the others a "no" sign. */
function dropLook(status: TaskStatus, dragged: Dragged | null) {
  if (!dragged || dragged.task.status === status) return { Icon: null, look: '' };
  if (!dragged.allowed.includes(status)) return { Icon: Ban, look: 'opacity-50' };
  const over = dragged.over === status;
  return {
    Icon: CircleArrowDown,
    look: over ? 'border-blue bg-navy outline-2 outline-blue' : 'border-dashed border-blue',
  };
}

function Column({ status, tasks, board, moving, dragged, onPointerDown, onMove }: ColumnProps) {
  const [all, setAll] = useState(false);
  const shown = all ? tasks : tasks.slice(0, firstCards);
  const { Icon, look } = dropLook(status, dragged);
  return (
    <section
      aria-labelledby={columnId(status)}
      data-column={status}
      className={cn('grid min-w-0 gap-2.5 rounded-xl border border-line bg-panel p-2.5', look)}
    >
      <h3 id={columnId(status)} tabIndex={-1} className="flex gap-2 px-1.5 py-1 font-semibold">
        {taskStatusName[status]}{' '}
        <span className="font-normal text-soft">
          <ChangingNumber n={tasks.length} />
        </span>
        {Icon && <Icon aria-hidden="true" className="my-1 ml-auto size-4 shrink-0" />}
      </h3>
      {tasks.length ? (
        <ul className="grid grid-cols-1 gap-2.5">
          {shown.map((task) => (
            <Card
              key={task.id}
              task={task}
              board={board}
              busy={moving === task.id}
              dragged={dragged?.task.id === task.id ? dragged : null}
              onPointerDown={(event) => onPointerDown(event, task)}
              onMove={(to) => onMove(task, to)}
            />
          ))}
        </ul>
      ) : (
        <p className="px-1.5 pb-1 text-sm text-soft">No tasks</p>
      )}
      {shown.length < tasks.length && (
        <Button
          look="quiet"
          aria-label={`Show ${tasks.length - shown.length} more in ${taskStatusName[status]}`}
          onClick={() => setAll(true)}
        >
          Show {tasks.length - shown.length} more
        </Button>
      )}
    </section>
  );
}

interface CardProps {
  task: Task;
  board: Task[];
  busy: boolean;
  /** Set while this card is being dragged. */
  dragged: Dragged | null;
  onPointerDown: (event: PointerEvent<HTMLElement>) => void;
  onMove: (to: TaskStatus) => void;
}

function Card({ task, board, busy, dragged, onPointerDown, onMove }: CardProps) {
  const organization = useOrganization();
  const movable = canMove(task, organization);
  const refused =
    dragged?.over && dragged.over !== task.status && !dragged.allowed.includes(dragged.over);
  return (
    <MovingItem
      layout="position"
      layoutId={task.id}
      layoutDependency={board}
      onPointerDown={movable && !busy ? onPointerDown : undefined}
      className={cn(
        'grid gap-1.5 rounded-lg border border-line bg-navy px-3 pt-1 pb-3 transition-[rotate,scale,box-shadow] duration-normal ease-glide',
        // Otherwise a long press on a phone selects the text or opens the link's preview.
        movable && 'cursor-grab select-none [-webkit-touch-callout:none]',
        dragged &&
          'scale-102 rotate-[1.5deg] cursor-grabbing border-blue shadow-xl shadow-bg [&_a]:cursor-[inherit]',
        refused && 'rotate-0 cursor-no-drop',
      )}
    >
      <Link
        href={taskPath(organization.slug, task.id)}
        // The browser's own dragging of links would take over.
        draggable={movable ? false : undefined}
        className="flex min-h-11 items-center font-medium wrap-anywhere transition-colors duration-fast hover:text-blue hover:underline"
      >
        {task.title}
      </Link>
      <div className="grid gap-0.5 text-sm text-soft">
        <Owner owner={task.owner} />
        <span>{priorityName[task.priority]} priority</span>
        <span className="flex gap-1.5">
          Ends <Ends task={task} />
        </span>
        <TaskFindings task={task} />
      </div>
      {movable && (
        <Menu>
          <MenuTrigger
            id={cardId(task.id)}
            aria-label={`Move ${task.title}`}
            aria-disabled={busy || undefined}
            className={cn(buttonStyle({ look: 'quiet' }), 'mt-1.5 px-3')}
          >
            <ArrowRightLeft aria-hidden="true" className="size-4" />
            {busy ? 'Moving' : 'Move'}
          </MenuTrigger>
          <MenuContent align="start">
            {movesFrom(task).map(({ to, name }) => (
              <MenuItem key={to} onSelect={() => !busy && onMove(to)}>
                {name}
              </MenuItem>
            ))}
          </MenuContent>
        </Menu>
      )}
    </MovingItem>
  );
}
