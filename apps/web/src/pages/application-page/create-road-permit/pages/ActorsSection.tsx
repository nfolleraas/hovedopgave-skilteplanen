import { Dialog, DialogContent, DialogTitle } from '@mui/material';
import type { ReactElement, ReactNode } from 'react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ApplicationType } from '../../../../types/application.types.js';
import {
  ActorRole,
  type SavedActor,
} from '../../../actors-page/actor.types.js';
import { ActorForm } from '../../../actors-page/actor-form.js';
import type { ActorsPageContext } from '../../../actors-page/actors-page.context.js';
import ActorsPage from '../../../actors-page/index.js';

/**
 * Keeps actor creation and editing inside the application's fourth step.
 * A new actor that is not private is expanded with a new contact person form
 * open, since such an actor needs a contact person.
 * @param props - The actors, how to render their contact persons and the
 * handler that opens a new contact person form
 * @returns The actor list and the actor editor dialog
 */
export function ActorsSection({
  context,
  renderContacts,
  applicationType,
  onAddContact,
}: {
  context: ActorsPageContext;
  renderContacts: (actor: SavedActor) => ReactNode;
  applicationType?: ApplicationType;
  /** Opens a new contact person form for the actor. */
  onAddContact?: (actorId: string) => void;
}): ReactElement {
  const { t } = useTranslation();
  const [editor, setEditor] = useState<SavedActor | 'create' | null>(null);
  const [createdActorId, setCreatedActorId] = useState<string | null>(null);
  // Read only in handlers, so it does not need to rerender the dialog.
  const isSaving = useRef(false);

  return (
    <>
      <ActorsPage
        context={context}
        expandActorId={createdActorId}
        onCreate={() => setEditor('create')}
        onEdit={setEditor}
        renderContacts={renderContacts}
      />
      <Dialog
        aria-labelledby="application-actor-editor-title"
        fullWidth
        maxWidth="md"
        onClose={() => {
          if (!isSaving.current) setEditor(null);
        }}
        open={editor !== null}
      >
        <DialogTitle id="application-actor-editor-title">
          {t(editor === 'create' ? 'actors.create' : 'actors.form.updateActor')}
        </DialogTitle>
        <DialogContent>
          {editor && (
            <ActorForm
              applicationType={applicationType}
              initialActor={editor === 'create' ? undefined : editor}
              key={editor === 'create' ? 'create' : editor.uuid}
              onCancel={() => setEditor(null)}
              onSave={async (values) => {
                isSaving.current = true;
                try {
                  if (editor === 'create') {
                    const saved = await context.createActor(values);
                    if (saved.role !== ActorRole.Private) {
                      setCreatedActorId(saved.uuid);
                      onAddContact?.(saved.uuid);
                    }
                  } else {
                    await context.updateActor(editor.uuid, values);
                  }
                  setEditor(null);
                } finally {
                  isSaving.current = false;
                }
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
