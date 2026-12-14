import { Alert, Button, Typography } from '@mui/material';
import { useTranslation } from 'react-i18next';
import type { ApplicationType } from '../../../../types/application.types.js';
import type { ContactPersonPersistence } from '../../../../types/contact-person.types.js';
import { ActorRole } from '../../../actors-page/actor.types.js';
import type { ActorsPageContext } from '../../../actors-page/actors-page.context.js';
import { ContactsStep } from '../../steps/contacts-step/contacts-step.js';
import type { useContactPersons } from '../useContactPersons.js';
import { ActorsSection } from './ActorsSection.js';

type ContactPersonsPageProps = {
  actorContext: ActorsPageContext;
  applicationType: ApplicationType;
  contacts: ReturnType<typeof useContactPersons> & {
    persistence?: ContactPersonPersistence;
  };
};

/**
 * The actors on the draft, each with its contact persons. Actors are created,
 * updated and deleted here, and so are their contact persons.
 * @param props - The actor state, application type and contact editor state
 * @returns The contact editor or its loading and error feedback
 */
export function ContactPersonsPage({
  actorContext,
  applicationType,
  contacts,
}: ContactPersonsPageProps) {
  const { t } = useTranslation();
  const { load, state, dispatch, retry } = contacts;

  if (load.status === 'loading') {
    return <Typography role="status">{t('permit.contact.loading')}</Typography>;
  }
  if (load.status === 'error') {
    return (
      <Alert
        action={
          <Button color="inherit" onClick={retry} sx={{ minHeight: 44 }}>
            {t('permit.contact.retry')}
          </Button>
        }
        severity="error"
      >
        {t('permit.contact.loadError')}
      </Alert>
    );
  }
  return (
    <ContactsStep
      actors={actorContext.actors}
      application={load.application}
      dispatch={dispatch}
      maxContactsPerActor={contacts.persistence ? 1 : undefined}
      persistence={contacts.persistence}
      state={state}
    >
      {(contactsFor, addContactFor) => (
        <ActorsSection
          applicationType={applicationType}
          context={actorContext}
          onAddContact={addContactFor}
          renderContacts={(actor) =>
            actor.role === ActorRole.Private ? null : contactsFor(actor.uuid)
          }
        />
      )}
    </ContactsStep>
  );
}
