import { problems } from '@sentineldesk/contracts';
import { route, type Route } from '../../core/route';

export const problemRoutes: Route[] = [
  // Public, because the sign-in pages can fail too. It only writes to the log.
  route(problems.report, 'public', async ({ body, limits, network, log, requestId }) => {
    await limits.use('problemIp', network);
    log.error({ requestId, kind: body.kind, page: body.page, at: body.at }, 'browser error');
  }),
];
