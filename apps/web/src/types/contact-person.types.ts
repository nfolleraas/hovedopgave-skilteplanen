import type { Availability } from '../constants/domain-enums.js';
import type { WizardApplication } from './application.types.js';

/** Contact person as returned by the contact persons API. */
export interface ContactPerson {
  uuid: string;
  applicationId: string;
  /** The actor the contact person belongs to. An actor can have several. */
  actorId: string;
  name: string;
  availability: Availability;
  phoneNumber: string;
  email: string;
}

export type ContactPersonApplication = WizardApplication;

export interface ApplicationContactPersons {
  application: ContactPersonApplication;
  contactPersons: ContactPerson[];
}

/** Fields sent when creating or updating a contact person. */
export type ContactPersonInput = Partial<
  Omit<ContactPerson, 'uuid' | 'applicationId' | 'actorId'>
>;

/** Form values are kept as text so the user's input is never reformatted. */
export interface ContactPersonFormValues {
  name: string;
  availability: Availability | '';
  phoneNumber: string;
  email: string;
}

export type ContactPersonFormField = keyof ContactPersonFormValues;
