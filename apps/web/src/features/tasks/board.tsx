'use client';

import { TaskStatus, type Task } from '@sentineldesk/contracts';
import { ArrowRightLeft } from 'lucide-react';
import { li as MovingItem } from 'motion/react-m';
import Link from 'next/link';
import { useLayoutEffect, useRef, useState } from 'react';
import { Glide } from '@/components/glide';
import { Button, buttonStyle } from '@/components/ui/button';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/ui/menu';
import { Problem } from '@/components/ui/notice';
import { taskPath } from '@/lib/paths';
import { cn } from '@/lib/cn';
import { priorityName, taskStatusName } from '@/lib/words';
import { useOrganization } from '../shell/organization';
import { canMove, movesFrom, useMoveTask } from './moves';
import { Ends, Owner, TaskFindings } from './task-parts';

/** Long columns start with this many cards. */
const firstCards = 20;
const cardId = (id: string) => `move-${id}`;
const columnId = (status: TaskStatus) => `column-${status}`;

/** One column for each status. Cards move with a menu, which works by touch and by keyboard. */
export function Board({ tasks }: { tasks: Task[] }) {
  const { move, moving, problem } = useMoveTask();
  const moved = useRef<{ id: string; to: TaskStatus }>(null);

  // A moved card is a new element in another column, so its focus has to follow by hand. This is
  // done before the card starts to glide, so that the page scrolls to where the card will be.
  useLayoutEffect(() => {
    if (!moved.current) return;
    const { id, to } = moved.current;
    if (tasks.find((task) => task.id === id)?.status !== to) return;
    moved.current = null;
    if (document.activeElement === document.body)
      (document.getElementById(cardId(id)) ?? document.getElementById(columnId(to)))?.focus();
  }, [tasks]);

  return (
    <div className="@container grid gap-4">
      <Problem>{problem}</Problem>
      <Glide>
        <div className="grid items-start gap-4 @md:grid-cols-2 @2xl:grid-cols-4">
          {TaskStatus.options.map((status) => (
            <Column
              key={status}
              status={status}
              tasks={tasks.filter((task) => task.status === status)}
              board={tasks}
              moving={moving}
              onMove={(task, to) => {
                moved.current = { id: task.id, to };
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
  onMove: (task: Task, to: TaskStatus) => void;
}

function Column({ status, tasks, board, moving, onMove }: ColumnProps) {
  const [all, setAll] = useState(false);
  const shown = all ? tasks : tasks.slice(0, firstCards);
  return (
    <section
      aria-labelledby={columnId(status)}
      className="grid min-w-0 gap-2.5 rounded-xl border border-line bg-panel p-2.5"
    >
      <h3 id={columnId(status)} tabIndex={-1} className="flex gap-2 px-1.5 py-1 font-semibold">
        {taskStatusName[status]} <span className="font-normal text-soft">{tasks.length}</span>
      </h3>
      {tasks.length ? (
        <ul className="grid grid-cols-1 gap-2.5">
          {shown.map((task) => (
            <Card
              key={task.id}
              task={task}
              board={board}
              busy={moving === task.id}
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
  onMove: (to: TaskStatus) => void;
}

function Card({ task, board, busy, onMove }: CardProps) {
  const organization = useOrganization();
  return (
    <MovingItem
      layout="position"
      layoutId={task.id}
      layoutDependency={board}
      className="grid gap-1.5 rounded-lg border border-line bg-navy px-3 pt-1 pb-3"
    >
      <Link
        href={taskPath(organization.slug, task.id)}
        className="flex min-h-11 items-center font-medium wrap-anywhere transition-colors duration-150 hover:text-blue hover:underline"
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
      {canMove(task, organization) && (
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
