import type { Task, TaskSort } from '@sentineldesk/contracts';
import Link from 'next/link';
import { Cell, Row, Table } from '@/components/ui/table';
import { taskPath } from '@/lib/paths';
import { sortedColumn, type Sorting } from '@/lib/sorting';
import { priorityName, projectStatusName, taskStatusName } from '@/lib/words';
import { useOrganization } from '../shell/organization';
import { Ends, Owner, TaskFindings } from './task-parts';

interface Props {
  tasks: Task[];
  /** For lists that mix the tasks of several projects. */
  withProject?: boolean;
  /** Left out where the order is fixed. */
  sorting?: Sorting<TaskSort>;
}

export function TaskTable({ tasks, withProject, sorting }: Props) {
  const { slug: org } = useOrganization();
  return (
    <Table
      label="Tasks"
      columns={[
        sortedColumn('Task', 'title', sorting),
        ...(withProject ? ['Project'] : []),
        sortedColumn('Owner', 'owner', sorting),
        'Status',
        sortedColumn('Priority', 'priority', sorting),
        sortedColumn('Ends', 'endsOn', sorting),
      ]}
    >
      {tasks.map((task) => (
        <Row key={task.id}>
          <Cell className="py-1.5 columns:min-w-40">
            <Link
              href={taskPath(org, task.id)}
              className="flex min-h-11 items-center font-medium wrap-anywhere transition-colors duration-150 hover:text-blue hover:underline"
            >
              {task.title}
            </Link>
            {task.findings.worst && (
              <div className="pb-1.5 text-sm">
                <TaskFindings task={task} />
              </div>
            )}
          </Cell>
          {withProject && (
            <Cell label="Project">
              <span className="wrap-anywhere columns:line-clamp-2">{task.project.name}</span>
              {task.project.status !== 'active' && (
                <span className="block text-sm text-soft">
                  {projectStatusName[task.project.status]}
                </span>
              )}
            </Cell>
          )}
          <Cell label="Owner" className="columns:min-w-32">
            <Owner owner={task.owner} />
          </Cell>
          <Cell label="Status" className="columns:whitespace-nowrap">
            {taskStatusName[task.status]}
          </Cell>
          <Cell label="Priority">{priorityName[task.priority]}</Cell>
          <Cell label="Ends">
            <Ends task={task} />
          </Cell>
        </Row>
      ))}
    </Table>
  );
}
