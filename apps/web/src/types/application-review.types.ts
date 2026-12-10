import type { ApplicationType, Status } from '../constants/domain-enums.js';
import type {
  ActorRole,
  ContactAvailability,
} from '../pages/actors-page/actor.types.js';
import type { DocumentType } from '../pages/documents-page/document.types.js';

/** One row in the caseworker's list of submitted applications (UC-008). */
export interface SubmittedApplication {
  caseNumber: string;
  title: string;
  type: ApplicationType;
  status: Status;
  /** The permit's start date, or null when the application has no permit. */
  startDate: string | null;
}

/** A postal address as the review API returns it. */
export interface ReviewAddress {
  street: string;
  houseNumber: string;
  postalCode: string;
  city: string;
}

/** Everything the caseworker reviews before deciding (UC-008 steps 3–4). */
export interface ApplicationDetails {
  caseNumber: string;
  title: string;
  type: ApplicationType;
  status: Status;
  municipalityName: string | null;
  trafficChanges: string[];
  accessWays: string | null;
  permit: {
    startDate: string;
    endDate: string;
    usage: string;
    usageDescription: string | null;
    materials: {
      uuid: string;
      type: string;
      amount: number;
      description: string;
    }[];
  } | null;
  areas: {
    uuid: string;
    roadName: string;
    houseNumberFrom: string | null;
    houseNumberTo: string | null;
    postalCode: string;
    city: string | null;
    alternativeDescription: string | null;
  }[];
  trafficCalmingMeasures: {
    id: string;
    type: string;
    protectionLevel: string;
    scope: string;
    description: string;
  }[];
  actors: {
    uuid: string;
    name: string;
    role: ActorRole;
    phoneNumber: string;
    email: string;
    cvrNumber: string | null;
    department: string | null;
    address: ReviewAddress;
    contactPersons: {
      uuid: string;
      name: string;
      availability: ContactAvailability;
      phoneNumber: string;
      email: string;
    }[];
  }[];
  documents: {
    uuid: string;
    name: string;
    documentType: DocumentType;
    url: string;
    date: string;
  }[];
  applicant: {
    name: string;
    type: 'Private' | 'Business';
    phoneNumber: string;
    email: string;
    cvrNumber: string | null;
    address: ReviewAddress | null;
  } | null;
}

/** The decisions a caseworker can register. */
export type ApplicationDecision = 'approve' | 'reject';

/** The API's answer to a decision. */
export interface ApplicationDecisionResult {
  caseNumber: string;
  status: Status;
}
