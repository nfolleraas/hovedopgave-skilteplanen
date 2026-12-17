import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test } from 'vitest';
import { getActors } from '../../../../api/actors.api.js';
import {
  buildActor,
  buildContactPerson,
  FakeContactPersonsApi,
} from '../../../../test/fake-contact-persons-api.js';
import { renderWithProviders } from '../../../../test/render.js';
import type { ContactPersonApplication } from '../../../../types/contact-person.types.js';
import { ActorRole } from '../../../actors-page/actor.types.js';
import { useApplicationActors } from '../../../actors-page/use-application-actors.js';
import { ContactPersonsPage } from '../../create-road-permit/pages/ContactPersonsPage.js';
import type { ApplicationActorDraft } from '../../create-road-permit/RoadPermitApplication.types.js';
import { useContactPersons } from '../../create-road-permit/useContactPersons.js';

const contractor = buildActor('actor-1', {
  name: 'Graveselskabet A/S',
  role: ActorRole.Contractor,
});
const networkOperator = buildActor('actor-2', {
  name: 'Fiberselskabet A/S',
  role: ActorRole.NetworkOperator,
});

let api: FakeContactPersonsApi | null = null;

afterEach(() => {
  api?.restore();
  api = null;
});

/**
 * Exercises the API-backed contact editor with explicitly seeded actors.
 * @param props - The actor drafts supplied by the test fixture
 * @returns The API-backed contact editor
 */
function ContactsForApp1({
  initial = [],
}: {
  initial?: ApplicationActorDraft[];
}) {
  const actorContext = useApplicationActors(initial);
  const contacts = useContactPersons('APP-1', actorContext);
  return (
    <ContactPersonsPage
      actorContext={actorContext}
      applicationType="ExcavationPermit"
      contacts={contacts}
    />
  );
}

async function waitForLoad() {
  await waitFor(() => {
    expect(screen.queryByText('Henter kontaktpersoner…')).toBeNull();
    expect(screen.queryByText('Henter aktører…')).toBeNull();
  });
}

type User = ReturnType<typeof userEvent.setup>;

/**
 * Opens the API-backed contact editor with seeded actors and contact responses.
 * @param setup - Configures the fake API fixture
 * @param application - Overrides the fixture application
 * @param options - Controls whether actor sections start expanded
 * @returns The user interaction helper and installed fake API
 */
async function renderStep(
  setup: (api: FakeContactPersonsApi) => void = () => {},
  application?: ContactPersonApplication,
  { expand = true }: { expand?: boolean } = {},
) {
  api = new FakeContactPersonsApi(application).install();
  setup(api);
  const user = userEvent.setup();
  const initial = await getActors(undefined, 'APP-1');
  renderWithProviders(<ContactsForApp1 initial={initial} />);
  await waitForLoad();
  if (expand) await expandActors(user);
  return { user, api };
}

/** Opens every actor section; they start collapsed. */
async function expandActors(user: User) {
  const toggles = document.querySelectorAll<HTMLButtonElement>(
    'button[aria-controls^="actor-"][aria-expanded="false"]',
  );
  for (const toggle of toggles) await user.click(toggle);
}

/** The details of one actor, with its contact persons. */
function actorSection(name: string) {
  const toggle = button(name);
  return document.getElementById(
    toggle.getAttribute('aria-controls') ?? '',
  ) as HTMLElement;
}

const addAtContractor = 'Opret kontakt hos Graveselskabet A/S';

function field(name: RegExp) {
  return screen.getByRole('textbox', { name });
}

function button(name: string | RegExp) {
  return screen.getByRole('button', { name });
}

async function choose(user: User, select: RegExp, option: string) {
  await user.click(screen.getByRole('combobox', { name: select }));
  await user.click(await screen.findByRole('option', { name: option }));
}

async function fillContact(user: User) {
  await user.type(field(/Navn/), 'Jens Jensen');
  await choose(user, /Tilgængelighed/, 'Aften');
  await user.type(field(/Telefonnummer/), '12345678');
  await user.type(field(/E-mail/), 'jens@example.com');
}

async function confirmDelete(user: User) {
  await user.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: 'Slet',
    }),
  );
}

describe('ContactsStep', () => {
  test('shows the actors collapsed, with their details when opened', async () => {
    const { user } = await renderStep(
      (fake) =>
        fake
          .withActors(contractor, networkOperator)
          .seed(buildContactPerson('contact-1')),
      undefined,
      { expand: false },
    );

    const toggle = button('Graveselskabet A/S');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(actorSection('Graveselskabet A/S').hidden).toBe(true);

    await user.click(toggle);

    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const section = within(actorSection('Graveselskabet A/S'));
    expect(section.getByText('Entreprenør')).toBeTruthy();
    expect(section.getByText('Demovej 10, 5000 Odense C')).toBeTruthy();
    expect(section.getByText('Jens Jensen')).toBeTruthy();
    // The other actor stays collapsed.
    expect(button('Fiberselskabet A/S').getAttribute('aria-expanded')).toBe(
      'false',
    );
    // The actor step manages the actors themselves.
    expect(button('Opdater Graveselskabet A/S')).toBeTruthy();
    expect(button('Opret aktør')).toBeTruthy();
  });

  test('creates a contact person for the chosen actor (UC-031)', async () => {
    const { user, api } = await renderStep((fake) =>
      fake.withActors(contractor, networkOperator),
    );

    const actor = actorSection('Fiberselskabet A/S');
    await user.click(button('Opret kontakt hos Fiberselskabet A/S'));

    const dialog = screen.getByRole('dialog', { name: 'Ny kontaktperson' });
    expect(within(dialog).getByRole('textbox', { name: /Navn/ })).toBeTruthy();
    expect(actor.contains(dialog)).toBe(false);
    expect(document.activeElement).toBe(within(dialog).getByRole('heading'));
    await fillContact(user);
    await user.click(button('Gem kontaktperson'));

    expect(
      await screen.findByText('Kontaktpersonen Jens Jensen er oprettet.'),
    ).toBeTruthy();
    expect(api.changes()).toEqual([
      {
        method: 'POST',
        path: '/api/contact-persons',
        body: {
          applicationId: 'APP-1',
          actorId: 'actor-2',
          name: 'Jens Jensen',
          availability: 'Evening',
          phoneNumber: '12345678',
          email: 'jens@example.com',
        },
      },
    ]);
    // The new contact person is listed under its actor, and the form closes.
    const section = within(actorSection('Fiberselskabet A/S'));
    expect(section.getByText('Jens Jensen')).toBeTruthy();
    expect(section.getByText('Telefonnummer: 12 34 56 78')).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: /Navn/ })).toBeNull();
  });

  test('shows the validation errors and sends nothing (UC-031 F1 to F4)', async () => {
    const { user, api } = await renderStep((fake) =>
      fake.withActors(contractor),
    );

    await user.click(button(addAtContractor));
    await user.click(button('Gem kontaktperson'));

    expect(
      screen.getByText(
        'Kontaktpersonen kan ikke gemmes endnu. Ret felterne markeret med rødt.',
      ),
    ).toBeTruthy();
    expect(screen.getByText('Navn skal udfyldes')).toBeTruthy();
    expect(screen.getByText('Vælg en tilgængelighed')).toBeTruthy();
    expect(screen.getByText('Telefonnummer skal udfyldes')).toBeTruthy();
    expect(screen.getByText('E-mail skal udfyldes')).toBeTruthy();
    // Focus moves to the first invalid field.
    expect(document.activeElement).toBe(field(/Navn/));

    await user.type(field(/Telefonnummer/), '1234');
    await user.type(field(/E-mail/), 'jens@');
    await user.click(button('Gem kontaktperson'));

    expect(screen.getByText('Telefonnummer skal være 8 cifre')).toBeTruthy();
    expect(
      screen.getByText('Indtast en gyldig e-mailadresse, fx navn@firma.dk'),
    ).toBeTruthy();
    expect(api.changes()).toEqual([]);
  });

  test('cancelling a new contact person removes it', async () => {
    const { user, api } = await renderStep((fake) =>
      fake.withActors(contractor),
    );

    await user.click(button(addAtContractor));
    await user.type(field(/Navn/), 'Jens Jensen');
    await user.click(button('Annuller'));

    expect(screen.queryByRole('textbox', { name: /Navn/ })).toBeNull();
    expect(
      within(actorSection('Graveselskabet A/S')).getByText(
        'Der er endnu ingen kontaktpersoner på aktøren.',
      ),
    ).toBeTruthy();
    expect(document.activeElement).toBe(button(addAtContractor));
    expect(api.changes()).toEqual([]);
  });

  test('cancelling an edit keeps the saved details', async () => {
    const { user, api } = await renderStep((fake) =>
      fake.withActors(contractor).seed(buildContactPerson('contact-1')),
    );

    await user.click(button('Redigér Jens Jensen'));
    await user.clear(field(/Navn/));
    await user.type(field(/Navn/), 'Ny Kontakt');
    await user.click(button('Annuller'));

    expect(screen.getByText('Jens Jensen')).toBeTruthy();
    await user.click(button('Redigér Jens Jensen'));
    expect((field(/Navn/) as HTMLInputElement).value).toBe('Jens Jensen');
    expect(api.changes()).toEqual([]);
  });

  test('saves an edited contact person (UC-033)', async () => {
    const { user, api } = await renderStep((fake) =>
      fake.withActors(contractor).seed(buildContactPerson('contact-1')),
    );

    const edit = button('Redigér Jens Jensen');
    await user.click(edit);

    const dialog = screen.getByRole('dialog', {
      name: 'Rediger kontaktperson',
    });
    const phone = within(dialog).getByRole<HTMLInputElement>('textbox', {
      name: /Telefonnummer/,
    });
    expect(phone.value).toBe('12345678');
    await user.clear(phone);
    await user.type(field(/Telefonnummer/), '87654321');
    await user.click(button('Gem ændringer'));

    expect(
      await screen.findByText('Ændringerne til Jens Jensen er gemt.'),
    ).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(edit);
    expect(api.changes()).toEqual([
      {
        method: 'PATCH',
        path: '/api/contact-persons/contact-1',
        body: {
          name: 'Jens Jensen',
          availability: 'Day',
          phoneNumber: '87654321',
          email: 'jens@example.com',
        },
      },
    ]);
  });

  test('keeps focus in the edit dialog until it is dismissed', async () => {
    const { user, api } = await renderStep((fake) =>
      fake
        .withActors(contractor)
        .seed(
          buildContactPerson('contact-1'),
          buildContactPerson('contact-2', { name: 'Mette Hansen' }),
        ),
    );

    const edit = button('Redigér Jens Jensen');
    await user.click(edit);
    await user.type(field(/Navn/), ' Junior');
    expect(
      screen.queryByRole('button', { name: 'Redigér Mette Hansen' }),
    ).toBeNull();

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(edit);
    await user.click(button('Redigér Mette Hansen'));
    expect((field(/Navn/) as HTMLInputElement).value).toBe('Mette Hansen');
    expect(api.changes()).toEqual([]);
  });

  test('cancelling the delete dialog keeps the contact person (UC-032 A1)', async () => {
    const { user, api } = await renderStep((fake) =>
      fake
        .withActors(contractor)
        .seed(
          buildContactPerson('contact-1'),
          buildContactPerson('contact-2', { name: 'Mette Hansen' }),
        ),
    );

    await user.click(button('Slet Jens Jensen'));
    const dialog = await screen.findByRole('dialog');
    // UC-032 step 4: the dialog shows the contact person's details.
    expect(dialog.textContent).toContain('Jens Jensen · Graveselskabet A/S');
    expect(dialog.textContent).toContain('Dag · 12 34 56 78');
    await user.click(within(dialog).getByRole('button', { name: 'Annuller' }));

    expect(api.changes()).toEqual([]);
    expect(api.stored('contact-1')).toBeDefined();
  });

  test('deletes the contact person after confirmation (UC-032)', async () => {
    const { user, api } = await renderStep((fake) =>
      fake
        .withActors(contractor)
        .seed(
          buildContactPerson('contact-1'),
          buildContactPerson('contact-2', { name: 'Mette Hansen' }),
        ),
    );

    await user.click(button('Slet Jens Jensen'));
    await confirmDelete(user);

    expect(
      await screen.findByText('Kontaktpersonen Jens Jensen er slettet.'),
    ).toBeTruthy();
    expect(api.changes()).toEqual([
      {
        method: 'DELETE',
        path: '/api/contact-persons/contact-1',
        body: undefined,
      },
    ]);
    expect(api.stored('contact-1')).toBeUndefined();
  });

  test('does not delete the last contact person (UC-032 F1)', async () => {
    const { user, api } = await renderStep((fake) =>
      fake.withActors(contractor).seed(buildContactPerson('contact-1')),
    );

    await user.click(button('Slet Jens Jensen'));

    expect(
      screen.getByText(
        'Der skal være mindst én kontaktperson på ansøgningen. Opret en ny kontaktperson, før du sletter denne.',
      ),
    ).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api.changes()).toEqual([]);
  });

  test.each([
    [
      'LAST_CONTACT_PERSON',
      'Der skal være mindst én kontaktperson på ansøgningen. Opret en ny kontaktperson, før du sletter denne.',
    ],
    [
      'SOMETHING_ELSE',
      'Kontaktpersonen kunne ikke slettes. Prøv igen senere eller kontakt supporten.',
    ],
  ])(
    'shows the delete error %s in the dialog (UC-032 F1, F4)',
    async (code, message) => {
      const { user, api } = await renderStep((fake) =>
        fake
          .withActors(contractor)
          .seed(
            buildContactPerson('contact-1'),
            buildContactPerson('contact-2', { name: 'Mette Hansen' }),
          ),
      );

      await user.click(button('Slet Jens Jensen'));
      api.failNext(400, { code });
      await confirmDelete(user);

      expect(
        await within(screen.getByRole('dialog')).findByText(message),
      ).toBeTruthy();
      expect(api.stored('contact-1')).toBeDefined();
    },
  );

  test.each([
    [
      'APPLICATION_NOT_EDITABLE',
      'Kontaktpersoner kan kun ændres, mens ansøgningen er en kladde eller kræver rettelser.',
    ],
    [
      'ACTOR_NOT_FOUND',
      'Aktøren findes ikke længere på ansøgningen. Genindlæs siden.',
    ],
    [
      'CONTACT_PERSON_DUPLICATE',
      'Telefonnummeret eller e-mailen bruges allerede af en anden kontaktperson på ansøgningen.',
    ],
    [
      'CONTACT_PERSON_INVALID',
      'Oplysningerne blev afvist. Kontrollér felterne, og prøv igen.',
    ],
    [
      'SOMETHING_ELSE',
      'Kontaktpersonen kunne ikke gemmes. Prøv igen senere eller kontakt supporten.',
    ],
  ])(
    'shows %s from the API in Danish and keeps the input (UC-031 F5)',
    async (code, message) => {
      const { user, api } = await renderStep((fake) =>
        fake.withActors(contractor),
      );

      await user.click(button(addAtContractor));
      await fillContact(user);
      api.failNext(409, { code });
      await user.click(button('Gem kontaktperson'));

      expect(await screen.findByText(message)).toBeTruthy();
      expect((field(/Navn/) as HTMLInputElement).value).toBe('Jens Jensen');
    },
  );

  test('says so when the application has no actors', async () => {
    await renderStep();

    expect(
      screen.getByText('Der er endnu ingen aktører på ansøgningen.'),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Opret kontakt/ })).toBeNull();
  });

  test('adds another contact person to an actor that has one', async () => {
    const { user, api } = await renderStep((fake) =>
      fake.withActors(contractor).seed(buildContactPerson('contact-1')),
    );

    await user.click(button(addAtContractor));
    await user.type(field(/Navn/), 'Mette Hansen');
    await choose(user, /Tilgængelighed/, 'Nat');
    await user.type(field(/Telefonnummer/), '87654321');
    await user.type(field(/E-mail/), 'mette@example.com');
    await user.click(button('Gem kontaktperson'));

    expect(
      await screen.findByText('Kontaktpersonen Mette Hansen er oprettet.'),
    ).toBeTruthy();
    expect(api.changes()[0]?.body).toMatchObject({ actorId: 'actor-1' });
    expect(
      within(actorSection('Graveselskabet A/S')).getAllByRole('listitem'),
    ).toHaveLength(2);
  });

  test('road use applications do not send an availability (UC-031 A1)', async () => {
    const { user, api } = await renderStep(
      (fake) => fake.withActors(contractor),
      { caseNumber: 'APP-1', type: 'RoadUsePermit', status: 'Draft' },
    );

    await user.click(button(addAtContractor));
    // Availability is always Day, so there is no field for it.
    expect(
      screen.queryByRole('combobox', { name: /Tilgængelighed/ }),
    ).toBeNull();
    expect(screen.queryByText(/Tilgængelighed/)).toBeNull();
    await user.type(field(/Navn/), 'Jens Jensen');
    await user.type(field(/Telefonnummer/), '12345678');
    await user.type(field(/E-mail/), 'jens@example.com');
    await user.click(button('Gem kontaktperson'));

    await screen.findByText('Kontaktpersonen Jens Jensen er oprettet.');
    expect(api.changes()[0]?.body).not.toHaveProperty('availability');
  });

  test('is read-only when the application cannot be edited', async () => {
    await renderStep(
      (fake) =>
        fake.withActors(contractor).seed(buildContactPerson('contact-1')),
      { caseNumber: 'APP-1', type: 'ExcavationPermit', status: 'Approved' },
    );

    expect(screen.getByText('Jens Jensen')).toBeTruthy();
    expect(
      screen.getByText(
        'Kontaktpersoner kan kun ændres, mens ansøgningen er en kladde eller kræver rettelser.',
      ),
    ).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: 'Redigér Jens Jensen' }),
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Slet Jens Jensen' }),
    ).toBeNull();
    expect(screen.queryByRole('button', { name: /^Opret kontakt/ })).toBeNull();
  });

  test('shows an error with a retry when loading fails', async () => {
    api = new FakeContactPersonsApi().install();
    api.failNext(404, { code: 'APPLICATION_NOT_FOUND' });
    renderWithProviders(<ContactsForApp1 />);

    expect(
      await screen.findByText('Kontaktpersonerne kunne ikke hentes.'),
    ).toBeTruthy();
    await userEvent.setup().click(button('Prøv igen'));
    await waitForLoad();
    expect(
      screen.queryByText('Kontaktpersonerne kunne ikke hentes.'),
    ).toBeNull();
  });

  test('shows a format error as soon as the field is left', async () => {
    const { user } = await renderStep((fake) => fake.withActors(contractor));

    await user.click(button(addAtContractor));
    // Leaving an empty field does not complain yet.
    await user.click(field(/Navn/));
    await user.tab();
    expect(screen.queryByText('Navn skal udfyldes')).toBeNull();

    await user.type(field(/Telefonnummer/), '1234');
    await user.tab();
    expect(screen.getByText('Telefonnummer skal være 8 cifre')).toBeTruthy();

    // The error goes away while typing the rest of the number.
    await user.type(field(/Telefonnummer/), '5678');
    expect(screen.queryByText('Telefonnummer skal være 8 cifre')).toBeNull();
  });

  test('does not show format errors while editing a contact person', async () => {
    const { user } = await renderStep((fake) =>
      fake.withActors(contractor).seed(buildContactPerson('contact-1')),
    );

    await user.click(button('Redigér Jens Jensen'));
    await user.clear(field(/Telefonnummer/));
    await user.type(field(/Telefonnummer/), '1234');
    await user.tab();

    expect(screen.queryByText('Telefonnummer skal være 8 cifre')).toBeNull();

    await user.click(button('Gem ændringer'));
    expect(screen.getByText('Telefonnummer skal være 8 cifre')).toBeTruthy();
  });

  test('cleans up a pasted phone number and email', async () => {
    const { user, api } = await renderStep((fake) =>
      fake.withActors(contractor),
    );

    await user.click(button(addAtContractor));
    await user.type(field(/Navn/), 'Jens Jensen');
    await choose(user, /Tilgængelighed/, 'Dag');
    await user.click(field(/Telefonnummer/));
    await user.paste('+45 22 33 44 55');
    await user.click(field(/E-mail/));
    await user.paste(' jens@example.com ');

    expect((field(/Telefonnummer/) as HTMLInputElement).value).toBe('22334455');
    await user.click(button('Gem kontaktperson'));

    await screen.findByText('Kontaktpersonen Jens Jensen er oprettet.');
    expect(api.changes()[0]?.body).toMatchObject({
      phoneNumber: '22334455',
      email: 'jens@example.com',
    });
  });

  test('a contact person deleted in another tab disappears without an error', async () => {
    const { user, api } = await renderStep((fake) =>
      fake
        .withActors(contractor)
        .seed(
          buildContactPerson('contact-1'),
          buildContactPerson('contact-2', { name: 'Mette Hansen' }),
        ),
    );

    await user.click(button('Slet Jens Jensen'));
    api.failNext(404, { code: 'CONTACT_PERSON_NOT_FOUND' });
    await confirmDelete(user);

    expect(
      await screen.findByText(
        'Kontaktpersonen Jens Jensen var allerede slettet.',
      ),
    ).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: 'Slet Jens Jensen' }),
    ).toBeNull();
  });

  test('says so when an edited contact person was deleted in another tab', async () => {
    const { user, api } = await renderStep((fake) =>
      fake.withActors(contractor).seed(buildContactPerson('contact-1')),
    );

    await user.click(button('Redigér Jens Jensen'));
    await user.type(field(/Navn/), ' Junior');
    api.failNext(404, { code: 'CONTACT_PERSON_NOT_FOUND' });
    await user.click(button('Gem ændringer'));

    expect(
      await screen.findByText(
        'Kontaktpersonen findes ikke længere. Den kan være slettet i en anden fane. Genindlæs siden.',
      ),
    ).toBeTruthy();
    // The input is kept.
    expect((field(/Navn/) as HTMLInputElement).value).toBe(
      'Jens Jensen Junior',
    );
  });
});
