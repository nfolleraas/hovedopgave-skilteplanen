import { Status } from '../../../generated/prisma/enums.js';
import { canGiveFeedback, isFeedbackTargetValid } from './feedback-rules.js';

describe('feedback rules', () => {
  const itemIds = {
    areas: ['area-1'],
    materials: ['material-1'],
    actors: ['actor-1'],
  };

  it('only allows feedback while the application is under review', () => {
    expect(Object.values(Status).filter(canGiveFeedback)).toEqual([
      Status.InProgress,
    ]);
  });

  it.each([
    { category: 'title' },
    { category: 'areas', itemId: null },
    { category: 'areas', itemId: 'area-1' },
    { category: 'materials', itemId: 'material-1' },
    { category: 'actors', itemId: 'actor-1' },
  ] as const)('accepts a comment on %o', (target) => {
    expect(isFeedbackTargetValid(target, itemIds)).toBe(true);
  });

  it.each([
    { category: 'areas', itemId: 'material-1' },
    { category: 'actors', itemId: 'unknown' },
    { category: 'title', itemId: 'area-1' },
    { category: 'documents', itemId: 'document-1' },
  ] as const)('rejects a comment on %o', (target) => {
    expect(isFeedbackTargetValid(target, itemIds)).toBe(false);
  });
});
