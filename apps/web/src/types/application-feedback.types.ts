import type { SavedActor } from '../pages/actors-page/actor.types.js';
import type {
  MaterialEntry,
  RoadMarkingDetails,
} from '../pages/application-page/create-road-permit/formTypes.js';
import type { Document } from '../pages/documents-page/document.types.js';
import type { WizardApplication } from './application.types.js';
import type { Area } from './area.types.js';

/**
 * The parts of an application a caseworker can comment on. The API accepts the
 * values in apps/api/src/modules/feedback/rules/feedback-rules.ts.
 */
export const feedbackCategories = [
  'title',
  'areas',
  'materials',
  'actors',
  'roadMarking',
  'documents',
] as const;

export type FeedbackCategory = (typeof feedbackCategories)[number];

/** What a comment is about. */
export interface FeedbackTarget {
  category: FeedbackCategory;
  /** The commented area, material or actor. Null covers the whole category. */
  itemId: string | null;
}

/** A message written by a caseworker or an applicant. */
export interface FeedbackMessage {
  id: string;
  /** Null when the author is no longer known. */
  authorName: string | null;
  message: string;
  createdAt: string;
}

/** A caseworker's comment and the applicant's replies to it. */
export interface Feedback extends FeedbackMessage, FeedbackTarget {
  replies: FeedbackMessage[];
}

/** A new comment as it is sent to the API. */
export interface FeedbackInput extends FeedbackTarget {
  message: string;
}

/** An application in the caseworker's list. */
export interface ApplicationSummary extends WizardApplication {
  title: string;
  startDate: string | null;
}

/** A submitted application with everything the caseworker reads. */
export interface ReviewApplication extends WizardApplication {
  title: string;
  /** Null when no municipality was saved with the application. */
  municipalityName: string | null;
  /** Null for application types other than road use permits. */
  usageDetails: { usage: string; startDate: string; endDate: string } | null;
  areas: Area[];
  materials: MaterialEntry[];
  actors: SavedActor[];
  roadMarking: RoadMarkingDetails;
  documents: Document[];
}

/** The router state the application overview shows after a send. */
export interface SentFeedbackState {
  sentFeedbackTitle: string;
}

/** An application together with the feedback on it. */
export interface ApplicationFeedback {
  application: ReviewApplication;
  feedback: Feedback[];
}
