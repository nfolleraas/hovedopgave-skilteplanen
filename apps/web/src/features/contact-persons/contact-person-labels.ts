import type { ContactAvailability } from '../../pages/actors-page/actor.types.js';
import type { ContactPersonFormField } from '../../types/contact-person.types.js';

// The availability labels live in locales/*/translation.json under
// `wizard.enums`.
export const availabilityLabelKeys: Record<ContactAvailability, string> = {
  Day: 'wizard.enums.Availability.Day',
  Evening: 'wizard.enums.Availability.Evening',
  Night: 'wizard.enums.Availability.Night',
  AllDay: 'wizard.enums.Availability.AllDay',
};

/** The availability choices, in the order the form lists them. */
export const availabilityOptions = Object.keys(
  availabilityLabelKeys,
) as ContactAvailability[];

export const contactPersonFieldLabelKeys: Record<
  ContactPersonFormField,
  string
> = {
  name: 'contacts.fields.name',
  availability: 'contacts.fields.availability',
  phoneNumber: 'contacts.fields.phoneNumber',
  email: 'contacts.fields.email',
};

/** Shows an 8 digit phone number in pairs, e.g. `22 33 44 55`. */
export function formatPhoneNumber(phoneNumber: string): string {
  return /^\d{8}$/.test(phoneNumber)
    ? phoneNumber.replace(/(\d{2})(?=\d)/g, '$1 ')
    : phoneNumber;
}
