import { assessments } from '@sentineldesk/contracts';
import { route, type Route } from '../../core/route';
import * as service from './service';

/** The real permission is asked after the assessment is found: 404 comes before 403. */
const afterFinding = { organization: 'assessment.read' } as const;

export const assessmentRoutes: Route[] = [
  route(assessments.list, afterFinding, (c) => service.listAssessments(c, c.query)),
  route(assessments.create, { organization: 'assessment.manage' }, (c) =>
    service.createAssessment(c, c.body),
  ),
  route(assessments.get, afterFinding, (c) => service.getAssessment(c, c.params.id)),
  route(assessments.update, afterFinding, (c) => service.updateAssessment(c, c.params.id, c.body)),
  route(assessments.changeParticipants, afterFinding, (c) =>
    service.changeParticipants(c, c.params.id, c.body),
  ),
  route(assessments.changeStatus, afterFinding, (c) =>
    service.changeStatus(c, c.params.id, c.body),
  ),
  route(assessments.report, afterFinding, (c) => service.getReport(c, c.params.id)),
];
