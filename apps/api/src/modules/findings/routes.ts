import { findings } from '@sentineldesk/contracts';
import { route, type Route } from '../../core/route';
import { exportFindings } from './export';
import * as service from './service';
import { getTrend } from './trend';

/**
 * Everyone passes this check. The real one comes after the finding is found, so that someone who
 * cannot see it gets 404 and never 403.
 */
const afterFinding = { organization: 'finding.read' } as const;

export const findingRoutes: Route[] = [
  route(findings.list, afterFinding, (c) => service.listFindings(c, c.query)),
  route(findings.export, afterFinding, (c) => exportFindings(c, c.query)),
  route(findings.numbers, afterFinding, (c) => service.countNumbers(c)),
  route(findings.trend, afterFinding, (c) => getTrend(c)),
  route(findings.create, afterFinding, (c) => service.createFinding(c, c.params.id, c.body)),
  route(findings.get, afterFinding, (c) => service.getFinding(c, c.params.number)),
  route(findings.update, afterFinding, (c) => service.updateFinding(c, c.params.number, c.body)),
  route(findings.plan, afterFinding, (c) => service.planFix(c, c.params.number, c.body)),
  route(findings.link, afterFinding, (c) => service.linkTask(c, c.params.number, c.body)),
  route(findings.advance, afterFinding, (c) => service.advance(c, c.params.number, c.body)),
  route(findings.retest, afterFinding, (c) => service.recordRetest(c, c.params.number, c.body)),
  route(findings.confirm, afterFinding, (c) => service.confirmFix(c, c.params.number, c.body)),
  route(findings.closeWithoutFix, afterFinding, (c) =>
    service.closeWithoutFix(c, c.params.number, c.body),
  ),
  route(findings.reopen, afterFinding, (c) => service.reopen(c, c.params.number, c.body)),
  route(findings.addEvidence, afterFinding, (c) => service.addEvidence(c, c.params.number, c.body)),
  route(findings.removeEvidence, afterFinding, (c) =>
    service.removeEvidence(c, c.params.number, c.params.id),
  ),
  route(findings.history, afterFinding, (c) => service.listHistory(c, c.params.number, c.query)),
];
