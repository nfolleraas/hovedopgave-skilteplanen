import { expect, type Page, test } from '@playwright/test';
import type { ApplicationFeedback } from '../../../src/types/application-feedback.types';

// The language detector prefers an exact match, so en-GB would fall back to
// the document's own language.
test.use({
  locale: 'en',
  storageState: `${process.env.PLAYWRIGHT_SESSION_DIR}/worker`,
});

const loaded: ApplicationFeedback = {
  application: {
    caseNumber: 'APP-1',
    type: 'RoadUsePermit',
    status: 'InProgress',
    title: 'Facade on Vestergade',
    municipalityName: null,
    usageDetails: {
      usage: 'Construction',
      startDate: '2027-02-01T00:00:00.000Z',
      endDate: '2027-03-15T00:00:00.000Z',
    },
    areas: [],
    materials: [
      { id: 'material-1', type: 'Container', quantity: 2, notes: '' },
    ],
    actors: [],
    roadMarking: { trafficChanges: [], accessWays: '', trafficPrecautions: [] },
    documents: [],
  },
  feedback: [],
};
const comment = {
  category: 'materials',
  itemId: 'material-1',
  message: 'Where will it stand?',
} as const;

/**
 * Comments on a material, retries after a failed request, and sends the
 * feedback.
 * @param props - The Playwright fixtures containing the page
 * @returns A promise that resolves when the flow is verified
 */
async function verifyFeedback({ page }: { page: Page }): Promise<void> {
  const { caseNumber, title } = loaded.application;
  // The application list shown after a send.
  await page.route('**/api/applications/scopes', (route) =>
    route.fulfill({ json: ['all'] }),
  );
  await page.route('**/api/applications?scope=all', (route) =>
    route.fulfill({ json: [] }),
  );
  await page.route('**/api/feedback?applicationId=APP-1', (route) =>
    route.fulfill({ json: loaded }),
  );
  let releaseFirstResponse = (): void => undefined;
  const firstResponse = new Promise<void>((resolve) => {
    releaseFirstResponse = resolve;
  });
  let attempts = 0;
  await page.route('**/api/feedback', async (route) => {
    expect(route.request().postDataJSON()).toEqual({
      applicationId: caseNumber,
      comments: [comment],
    });
    attempts += 1;
    if (attempts === 1) {
      await firstResponse;
      await route.fulfill({ status: 500, json: {} });
      return;
    }
    const sent: ApplicationFeedback = {
      application: { ...loaded.application, status: 'ChangeRequired' },
      feedback: [
        {
          ...comment,
          id: 'feedback-1',
          authorName: 'Mette Holm',
          createdAt: '2026-12-19T10:00:00.000Z',
          replies: [],
        },
      ],
    };
    await route.fulfill({ status: 201, json: sent });
  });

  await page.goto(`/sagsbehandler/ansoegninger/${caseNumber}/feedback`);
  await page.getByRole('button', { name: 'Materials' }).click();
  await page
    .getByRole('button', { name: 'Give feedback on Container' })
    .click();
  await page.getByRole('textbox', { name: 'Message' }).fill(comment.message);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: 'Feedback', exact: true }).click();

  const create = page.getByRole('button', { name: 'Create feedback' });
  const send = page.getByRole('button', { name: 'Send feedback' });
  await expect(create).toBeVisible();
  await send.click();
  await page.getByRole('button', { name: 'Yes' }).click();
  // A comment added while sending would be lost, so none can be added.
  await expect(send).toBeDisabled();
  await expect(create).toBeHidden();
  releaseFirstResponse();

  await expect(page.getByText('Could not save the feedback.')).toBeVisible();
  await expect(
    page.getByText(/^You \(not sent yet\): Where will it/),
  ).toBeVisible();
  await expect(create).toBeVisible();
  await send.click();
  await page.getByRole('button', { name: 'Yes' }).click();

  // A saved send returns to the application list, which confirms it.
  await expect(page).toHaveURL('/ansoegninger');
  await expect(
    page.getByRole('heading', { level: 1, name: 'All applications' }),
  ).toBeVisible();
  await expect(
    page.getByText(`The feedback on "${title}" has been sent`),
  ).toBeVisible();
}

test('retries and sends feedback on an application', verifyFeedback);
