import type { Prisma } from '../../../generated/prisma/client.js';
import type {
  ActorRole,
  ApplicationType,
  DocumentType,
  MaterialType,
  Status,
  TrafficChange,
  Usage,
} from '../../../generated/prisma/enums.js';
import type { AddressModel } from '../../../generated/prisma/models.js';
import {
  type AreaResponse,
  toAreaResponse,
} from '../../areas/mappers/area.mapper.js';
import {
  type ContactPersonResponse,
  toContactPersonResponse,
} from '../../contact-persons/mappers/contact-person.mapper.js';
import type {
  applicationSummarySelect,
  reviewApplicationInclude,
} from '../feedback.repository.js';

export type ApplicationSummary = Prisma.ApplicationGetPayload<{
  select: typeof applicationSummarySelect;
}>;

export type ReviewApplication = Prisma.ApplicationGetPayload<{
  include: typeof reviewApplicationInclude;
}>;

type StoredFeedback = ReviewApplication['feedbacks'][number];

/** An application in the caseworker's list. */
export interface ApplicationSummaryResponse {
  caseNumber: string;
  title: string;
  type: ApplicationType;
  status: Status;
  startDate: Date | null;
}

interface ActorResponse {
  uuid: string;
  name: string;
  role: ActorRole;
  phoneNumber: string;
  email: string;
  cvrNumber: string | null;
  department: string | null;
  address: AddressModel;
  contactPersons: ContactPersonResponse[];
}

/** A submitted application with everything the caseworker reads. */
export interface ReviewApplicationResponse {
  caseNumber: string;
  title: string;
  type: ApplicationType;
  status: Status;
  municipalityName: string | null;
  usageDetails: { usage: Usage; startDate: Date; endDate: Date } | null;
  areas: AreaResponse[];
  materials: {
    id: string;
    type: MaterialType;
    quantity: number;
    notes: string;
  }[];
  actors: ActorResponse[];
  roadMarking: {
    trafficChanges: TrafficChange[];
    accessWays: string;
    trafficPrecautions: {
      type: string;
      protectionLevel: string;
      scope: string;
      description: string;
    }[];
  };
  documents: {
    uuid: string;
    name: string;
    documentType: DocumentType;
    url: string;
    date: Date;
    applicationId: string;
  }[];
}

/** A message written by a caseworker or an applicant. */
export interface FeedbackMessageResponse {
  id: string;
  authorName: string | null;
  message: string;
  createdAt: Date;
}

/** A comment on a part of the application, with the applicant's replies. */
export interface FeedbackResponse extends FeedbackMessageResponse {
  category: string;
  itemId: string | null;
  replies: FeedbackMessageResponse[];
}

/**
 * Maps a stored application to a row in the caseworker's list.
 * @param application - The stored application
 * @returns The summary returned by the API
 */
export function toApplicationSummaryResponse({
  roadUsePermit,
  ...application
}: ApplicationSummary): ApplicationSummaryResponse {
  return { ...application, startDate: roadUsePermit?.startDate ?? null };
}

/**
 * Maps a stored application to the data a caseworker reads. An actor can be on
 * several applications, so only this application's contact persons are kept.
 * @param application - The stored application with its relations
 * @returns The application returned by the API
 */
export function toReviewApplicationResponse(
  application: ReviewApplication,
): ReviewApplicationResponse {
  const { caseNumber, roadUsePermit } = application;

  return {
    caseNumber,
    title: application.title,
    type: application.type,
    status: application.status,
    municipalityName: application.municipality?.name ?? null,
    usageDetails: roadUsePermit && {
      usage: roadUsePermit.usage,
      startDate: roadUsePermit.startDate,
      endDate: roadUsePermit.endDate,
    },
    areas: application.areas.map(toAreaResponse),
    materials: (roadUsePermit?.materials ?? []).map((material) => ({
      id: material.uuid,
      type: material.type,
      quantity: material.amount,
      notes: material.description,
    })),
    actors: application.actors.map((actor) => ({
      uuid: actor.uuid,
      name: actor.name,
      role: actor.role,
      phoneNumber: actor.phoneNumber,
      email: actor.email,
      cvrNumber: actor.cvrNumber,
      department: actor.department,
      address: actor.address,
      contactPersons: actor.contactPersons
        .filter(({ applicationId }) => applicationId === caseNumber)
        .map(toContactPersonResponse),
    })),
    roadMarking: {
      trafficChanges: application.trafficChanges,
      accessWays: application.accessWays ?? '',
      trafficPrecautions: application.trafficCalmingMeasures.map(
        ({ type, protectionLevel, scope, description }) => ({
          type,
          protectionLevel,
          scope,
          description,
        }),
      ),
    },
    // The storage key is internal, so only the public fields are returned.
    documents: application.documents.map((document) => ({
      uuid: document.uuid,
      name: document.name,
      documentType: document.documentType,
      url: document.url,
      date: document.date,
      applicationId: document.applicationId,
    })),
  };
}

/**
 * Maps the stored feedback to comments. Feedback without a caseworker is
 * written by the applicant, and is shown as a reply to the caseworker's latest
 * earlier comment on the same part of the application.
 * @param application - The application with its feedback, oldest first
 * @returns The comments with their replies
 */
export function toFeedbackResponses(
  application: Pick<ReviewApplication, 'applicant' | 'feedbacks'>,
): FeedbackResponse[] {
  const comments: FeedbackResponse[] = [];

  for (const feedback of application.feedbacks) {
    const message = toMessageResponse(feedback, application.applicant);
    const repliedTo = feedback.caseWorker
      ? undefined
      : comments.findLast(
          ({ category, itemId }) =>
            category === feedback.category && itemId === feedback.itemId,
        );

    if (repliedTo) {
      repliedTo.replies.push(message);
    } else {
      comments.push({
        ...message,
        category: feedback.category,
        itemId: feedback.itemId,
        replies: [],
      });
    }
  }

  return comments;
}

/**
 * Maps stored feedback to a message with the name of its author.
 * @param feedback - The stored feedback
 * @param applicant - The applicant, who wrote it if no caseworker did
 * @returns The message returned by the API
 */
function toMessageResponse(
  feedback: StoredFeedback,
  applicant: ReviewApplication['applicant'],
): FeedbackMessageResponse {
  return {
    id: feedback.uuid,
    authorName: feedback.caseWorker?.name ?? applicant?.name ?? null,
    message: feedback.message,
    createdAt: feedback.createdAt,
  };
}
