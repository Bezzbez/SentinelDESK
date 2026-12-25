import { comments, tasks } from '@sentineldesk/contracts';
import { route, type Route } from '../../core/route';
import * as talk from './comments';
import { exportTasks } from './export';
import { listHistory } from './history';
import * as service from './service';

/**
 * Everyone passes this check. The real permission is asked after the record is found, so that
 * someone who cannot see it gets 404 and never 403.
 */
const afterFinding = { organization: 'task.read' } as const;

export const taskRoutes: Route[] = [
  route(tasks.list, afterFinding, (c) => service.listTasks(c, c.query)),
  route(tasks.export, afterFinding, (c) => exportTasks(c, c.query)),
  route(tasks.create, afterFinding, (c) => service.createTask(c, c.params.project, c.body)),
  route(tasks.get, afterFinding, (c) => service.getTask(c, c.params.id)),
  route(tasks.update, afterFinding, (c) => service.updateTask(c, c.params.id, c.body)),
  route(tasks.changeStatus, afterFinding, (c) => service.changeStatus(c, c.params.id, c.body)),
  route(tasks.history, afterFinding, (c) => listHistory(c, c.params.id, c.query)),

  route(comments.list, afterFinding, (c) => talk.listComments(c, c.params.id, c.query)),
  route(comments.add, afterFinding, (c) => talk.addComment(c, c.params.id, c.body)),
  route(comments.edit, afterFinding, (c) => talk.editComment(c, c.params.id, c.body)),
  route(comments.remove, afterFinding, (c) => talk.deleteComment(c, c.params.id)),
];
