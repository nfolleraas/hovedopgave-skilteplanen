import { act, renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { useApplicationActors } from '../../src/pages/actors-page/use-application-actors';
import type { ApplicationActorDraft } from '../../src/pages/application-page/create-road-permit/RoadPermitApplication.types';
import { useDraftDocuments } from '../../src/pages/documents-page/hooks/use-draft-documents';

const actor: ApplicationActorDraft = {
  uuid: 'local-actor',
  role: 'Private',
  name: 'Anna Jensen',
  phoneNumber: '12345678',
  email: 'anna@example.com',
  address: {
    street: 'Testvej',
    houseNumber: '1',
    postalCode: '5000',
    city: 'Odense',
  },
  contactPerson: {
    name: 'Bo Jensen',
    email: 'bo@example.com',
    phoneNumber: '87654321',
    availability: 'Day',
  },
};

it('retains restored contact values while editing and deleting actor drafts locally', /**
 * Verifies local actor edits preserve restored contacts and support deletion.
 * @returns A promise that resolves after checking the updated actor drafts
 */ async (): Promise<void> => {
  const { result } = renderHook(() => useApplicationActors([actor]));
  await act(() =>
    result.current.updateActor(actor.uuid, {
      ...actor,
      name: 'Anna Hansen',
      contactPerson: undefined,
    }),
  );
  expect(result.current.actors[0].name).toBe('Anna Hansen');
  expect(result.current.actors[0].contactPersons[0]).toMatchObject(
    actor.contactPerson ?? {},
  );
  await act(() =>
    result.current.createActor({ ...actor, email: 'another@example.com' }),
  );
  expect(result.current.actors).toHaveLength(2);
  await act(async () => {
    await result.current.deleteActor?.(actor.uuid);
  });
  expect(result.current.actors).toHaveLength(1);
});

it('restores document references and tracks overlapping upload batches across steps', /**
 * Verifies restored document references and concurrent upload tracking.
 * @returns A promise that resolves after checking uploads and local removal
 */ async (): Promise<void> => {
  const document = {
    uuid: 'upload',
    name: 'plan.pdf',
    applicationId: 'case',
    documentType: 'SignPlan' as const,
    date: '2026-12-02',
    url: '/api/private-preview',
  };
  const { result } = renderHook(() => useDraftDocuments([document]));
  act(() => {
    result.current.onUploadStateChange?.(true);
    result.current.onUploadStateChange?.(true);
  });
  act(() => result.current.onUploadStateChange?.(false));
  expect(result.current.isUploading).toBe(true);
  act(() => result.current.onUploadStateChange?.(false));
  expect(result.current.isUploading).toBe(false);
  await act(async () => {
    await result.current.deleteDocument?.(document.uuid);
    result.current.removeDocument(document.uuid);
  });
  expect(result.current.documents).toEqual([]);
});
