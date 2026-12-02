import { screen, waitFor, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { expect } from 'vitest';
import type { DocumentUploadResult } from '../../src/api/document-upload.api';
import type { Document } from '../../src/pages/documents-page/document.types';

type UploadDocumentMock = {
  mockResolvedValueOnce: (result: DocumentUploadResult) => unknown;
};

type UploadRequiredSignPlanOptions = {
  applicationId: string;
  uploadDocument: UploadDocumentMock;
  user: UserEvent;
};

/**
 * Uploads the sign plan required before a permit can be submitted.
 * @param options - The application, upload mock, and user-event instance
 * @returns A promise that resolves after the upload dialog closes
 */
export async function uploadRequiredSignPlan({
  applicationId,
  uploadDocument,
  user,
}: UploadRequiredSignPlanOptions) {
  const signPlan: Document = {
    applicationId,
    date: '2026-11-21T12:00:00.000Z',
    documentType: 'SignPlan',
    name: 'required-sign-plan.pdf',
    url: '/previews/required-sign-plan.pdf',
    uuid: 'required-sign-plan',
  };
  uploadDocument.mockResolvedValueOnce({
    document: signPlan,
    status: 'fulfilled',
  });

  await user.click(screen.getByRole('button', { name: 'Add signplan' }));
  const dialog = screen.getByRole('dialog', { name: 'Add signplan' });
  const input = dialog.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error('Sign-plan input was not rendered.');

  await user.upload(
    input,
    new File(['plan'], signPlan.name, { type: 'application/pdf' }),
  );
  await user.click(
    within(dialog).getByRole('button', { name: 'Close add signplan' }),
  );
  await waitFor(() =>
    expect(screen.queryByRole('dialog', { name: 'Add signplan' })).toBeNull(),
  );
}
