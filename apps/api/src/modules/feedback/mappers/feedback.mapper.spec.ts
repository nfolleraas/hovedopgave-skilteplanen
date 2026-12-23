import { toFeedbackResponses } from './feedback.mapper.js';

/**
 * Builds stored feedback on an area.
 * @param uuid - The ID, which is also used as the message
 * @param caseWorkerName - The caseworker, or null for the applicant
 * @param itemId - The commented area
 * @returns The stored feedback
 */
function createFeedback(
  uuid: string,
  caseWorkerName: string | null,
  itemId = 'area-1',
) {
  return {
    uuid,
    category: 'areas',
    itemId,
    IsRead: false,
    message: uuid,
    createdAt: new Date('2026-12-19T10:00:00.000Z'),
    applicationId: 'APP-1',
    caseWorkerId: caseWorkerName && 'SB-1',
    caseWorker: caseWorkerName ? { name: caseWorkerName } : null,
  };
}

describe('toFeedbackResponses', () => {
  it('shows applicant messages as replies to the latest matching comment', () => {
    const responses = toFeedbackResponses({
      applicant: { name: 'Anders' },
      feedbacks: [
        createFeedback('first', 'Mette'),
        createFeedback('second', 'Mette'),
        createFeedback('other area', 'Mette', 'area-2'),
        createFeedback('reply', null),
      ],
    });

    expect(
      responses.map(({ id, authorName, replies }) => ({
        id,
        authorName,
        replies: replies.map((reply) => [reply.id, reply.authorName]),
      })),
    ).toEqual([
      { id: 'first', authorName: 'Mette', replies: [] },
      { id: 'second', authorName: 'Mette', replies: [['reply', 'Anders']] },
      { id: 'other area', authorName: 'Mette', replies: [] },
    ]);
  });

  it('keeps an applicant message that has no comment to reply to', () => {
    expect(
      toFeedbackResponses({
        applicant: null,
        feedbacks: [createFeedback('alone', null)],
      }),
    ).toMatchObject([{ id: 'alone', authorName: null, replies: [] }]);
  });
});
