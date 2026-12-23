import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { expect, it, vi } from 'vitest';
import {
  createContactPerson,
  deleteContactPerson,
  getApplicationContactPersons,
  updateContactPerson,
} from '../../src/api/contact-persons.api.js';
import type { SavedActor } from '../../src/pages/actors-page/actor.types.js';
import { useApplicationActors } from '../../src/pages/actors-page/use-application-actors.js';
import { ContactPersonsPage } from '../../src/pages/application-page/create-road-permit/pages/ContactPersonsPage.js';
import type { ApplicationActorDraft } from '../../src/pages/application-page/create-road-permit/RoadPermitApplication.types.js';
import { useDraftContactPersons } from '../../src/pages/application-page/create-road-permit/useDraftContactPersons.js';
import { validateContacts } from '../../src/pages/application-page/create-road-permit/validation.js';
import { renderWithTranslations } from '../renderWithTranslations.js';

vi.mock('../../src/api/contact-persons.api.js', () => ({
  createContactPerson: vi.fn(),
  updateContactPerson: vi.fn(),
  deleteContactPerson: vi.fn(),
  getApplicationContactPersons: vi.fn(),
}));

const actor: ApplicationActorDraft = {
  uuid: 'local-actor',
  role: 'Contractor',
  cvrNumber: '12345678',
  name: 'Anna Jensen',
  email: 'anna@example.com',
  phoneNumber: '12345678',
  address: {
    street: 'Testvej',
    houseNumber: '1',
    postalCode: '5000',
    city: 'Odense',
  },
};

/**
 * Renders the real contact editor with local application state.
 * @param props - Actor snapshots restored with the application draft
 * @returns The contact editor and observable draft values
 */
function DraftContacts({
  initial,
}: {
  initial: ApplicationActorDraft[];
}): ReactElement {
  const actorContext = useApplicationActors(initial);
  const contacts = useDraftContactPersons(
    'draft-case',
    'RoadUsePermit',
    actorContext,
  );
  const { t } = useTranslation();
  const { contactValidationErrors } = validateContacts(
    actorContext,
    contacts,
    t,
  );
  return (
    <>
      <ContactPersonsPage
        actorContext={actorContext}
        applicationType="RoadUsePermit"
        contacts={contacts}
      />
      <output data-testid="actors">
        {JSON.stringify(actorContext.actors)}
      </output>
      <output data-testid="errors">{contactValidationErrors.join(', ')}</output>
    </>
  );
}

it('does not offer contact creation for private actors', /**
 * Checks that private actor cards do not expose contact editing controls.
 * @returns A promise that resolves after checking the available actions
 */ async (): Promise<void> => {
  const user = userEvent.setup();
  await renderWithTranslations(
    <DraftContacts initial={[{ ...actor, role: 'Private' }]} />,
  );
  await user.click(
    screen.getByRole('button', { name: actor.name, exact: true }),
  );
  expect(
    screen.queryByRole('button', { name: `Create contact at ${actor.name}` }),
  ).toBeNull();
  expect(screen.getByTestId('errors').textContent).toBe('');
});

it('allows an application without actors or contacts', /**
 * Checks that an empty actor list does not block application submission.
 * @returns A promise that resolves after checking the empty validation state
 */ async (): Promise<void> => {
  await renderWithTranslations(<DraftContacts initial={[]} />);
  expect(screen.getByTestId('errors').textContent).toBe('');
});

it('creates several contacts, edits and restores them through the local draft without API writes', /**
 * Verifies editor saves reach the actor snapshot and survive restoration.
 * @returns A promise that resolves after checking the restored contact
 */ async (): Promise<void> => {
  const user = userEvent.setup();
  const view = await renderWithTranslations(
    <DraftContacts initial={[actor]} />,
  );
  await user.click(
    screen.getByRole('button', { name: actor.name, exact: true }),
  );
  await user.click(
    screen.getByRole('button', { name: `Create contact at ${actor.name}` }),
  );
  await user.type(screen.getByRole('textbox', { name: /^Name/ }), 'Bo Jensen');
  await user.type(
    screen.getByRole('textbox', { name: /^Phone number/ }),
    '87654321',
  );
  await user.type(
    screen.getByRole('textbox', { name: /^Email/ }),
    'bo@example.com',
  );
  expect(screen.getByTestId('errors').textContent).not.toBe('');
  await user.click(screen.getByRole('button', { name: 'Save contact person' }));
  expect(screen.getByTestId('errors').textContent).toBe('');
  const add = screen.getByRole<HTMLButtonElement>('button', {
    name: `Create contact at ${actor.name}`,
  });
  expect(add.disabled).toBe(false);
  await user.click(add);
  await user.type(screen.getByRole('textbox', { name: /^Name/ }), 'Ida Lund');
  await user.type(
    screen.getByRole('textbox', { name: /^Phone number/ }),
    '87654322',
  );
  await user.type(
    screen.getByRole('textbox', { name: /^Email/ }),
    'ida@example.com',
  );
  await user.click(screen.getByRole('button', { name: 'Save contact person' }));

  await user.click(screen.getByRole('button', { name: 'Edit Bo Jensen' }));
  const name = screen.getByRole('textbox', { name: /^Name/ });
  await user.clear(name);
  await user.type(name, 'Bo Hansen');
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  const saved: SavedActor[] = JSON.parse(
    screen.getByTestId('actors').textContent ?? '[]',
  );
  expect(saved[0].contactPersons).toMatchObject([
    {
      name: 'Bo Hansen',
      email: 'bo@example.com',
      phoneNumber: '87654321',
      availability: 'Day',
    },
    { name: 'Ida Lund', email: 'ida@example.com', phoneNumber: '87654322' },
  ]);
  view.unmount();
  await renderWithTranslations(
    <DraftContacts
      initial={[{ ...actor, contactPersons: saved[0].contactPersons }]}
    />,
  );
  await user.click(
    screen.getByRole('button', { name: actor.name, exact: true }),
  );
  expect(screen.getByRole('button', { name: 'Edit Bo Hansen' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Edit Ida Lund' })).toBeTruthy();
  expect(screen.getByTestId('errors').textContent).toBe('');
  expect(getApplicationContactPersons).not.toHaveBeenCalled();
  expect(createContactPerson).not.toHaveBeenCalled();
  expect(updateContactPerson).not.toHaveBeenCalled();
});

it('restores a single-contact draft saved before actors held several contacts', /**
 * Verifies a legacy contact is restored and resaved in the list format.
 * @returns A promise that resolves after checking the converted snapshot
 */ async (): Promise<void> => {
  const user = userEvent.setup();
  const legacy = {
    ...actor,
    contactPerson: {
      name: 'Bo Jensen',
      email: 'bo@example.com',
      phoneNumber: '87654321',
    },
  };
  await renderWithTranslations(<DraftContacts initial={[legacy]} />);
  await user.click(
    screen.getByRole('button', { name: actor.name, exact: true }),
  );
  expect(screen.getByRole('button', { name: 'Edit Bo Jensen' })).toBeTruthy();
  expect(screen.getByTestId('errors').textContent).toBe('');
  const [saved] = JSON.parse(screen.getByTestId('actors').textContent ?? '[]');
  expect(saved).not.toHaveProperty('contactPerson');
  expect(saved.contactPersons).toMatchObject([legacy.contactPerson]);
});

it('deletes a draft contact locally after confirmation while retaining the other contact', /**
 * Verifies contact deletion updates the actor snapshot and summary validation.
 * @returns A promise that resolves after checking the remaining contact
 */ async (): Promise<void> => {
  const user = userEvent.setup();
  await renderWithTranslations(
    <DraftContacts
      initial={[
        {
          ...actor,
          contactPersons: [
            {
              name: 'Bo Jensen',
              email: 'bo@example.com',
              phoneNumber: '87654321',
            },
          ],
        },
        {
          ...actor,
          uuid: 'other-actor',
          name: 'Other Actor',
          contactPersons: [
            {
              name: 'Eva Jensen',
              email: 'eva@example.com',
              phoneNumber: '12345678',
            },
          ],
        },
      ]}
    />,
  );
  await user.click(
    screen.getByRole('button', { name: actor.name, exact: true }),
  );
  await user.click(screen.getByRole('button', { name: 'Delete Bo Jensen' }));
  await user.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }),
  );
  const saved: SavedActor[] = JSON.parse(
    screen.getByTestId('actors').textContent ?? '[]',
  );
  expect(saved[0].contactPersons).toEqual([]);
  expect(saved[1].contactPersons[0].name).toBe('Eva Jensen');
  expect(screen.getByTestId('errors').textContent).toBe(
    'Add a contact person for every non-private actor.',
  );
  expect(deleteContactPerson).not.toHaveBeenCalled();
});

it('removes an actor’s contacts from summary validation when the actor is deleted', /**
 * Verifies actor removal cannot leave stale contacts satisfying submission rules.
 * @returns A promise that resolves after checking the empty contact state
 */ async (): Promise<void> => {
  const user = userEvent.setup();
  await renderWithTranslations(
    <DraftContacts
      initial={[
        {
          ...actor,
          contactPersons: [
            {
              name: 'Bo Jensen',
              email: 'bo@example.com',
              phoneNumber: '87654321',
            },
          ],
        },
      ]}
    />,
  );
  expect(screen.getByTestId('errors').textContent).toBe('');
  await user.click(
    screen.getByRole('button', { name: `Delete ${actor.name}` }),
  );
  await user.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }),
  );
  expect(screen.getByTestId('actors').textContent).toBe('[]');
  expect(screen.getByTestId('errors').textContent).toBe('');
});
