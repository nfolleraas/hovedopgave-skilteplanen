import { Status } from '../../../generated/prisma/enums.js';
import {
  canDecideApplication,
  getDecisionAuditAction,
  isVisibleToCaseWorker,
} from './application-decision-rules.js';

describe('application decision rules', () => {
  it('allows a decision only on a submitted application', () => {
    expect(canDecideApplication(Status.InProgress)).toBe(true);
    for (const status of [
      Status.Draft,
      Status.Approved,
      Status.Rejected,
      Status.ChangeRequired,
    ]) {
      expect(canDecideApplication(status)).toBe(false);
    }
  });

  it('hides drafts from caseworkers', () => {
    expect(isVisibleToCaseWorker(Status.Draft)).toBe(false);
    expect(isVisibleToCaseWorker(Status.InProgress)).toBe(true);
    expect(isVisibleToCaseWorker(Status.Approved)).toBe(true);
  });

  it('names an audit action for each decision', () => {
    expect(getDecisionAuditAction(Status.Approved)).toBe(
      'application.approved',
    );
    expect(getDecisionAuditAction(Status.Rejected)).toBe(
      'application.rejected',
    );
  });
});
