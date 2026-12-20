import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { CaseWorkersService } from '../case-workers/case-workers.service.js';
import { demoCaseWorkerEmployeeNumber } from '../case-workers/demo-case-worker.js';
import { SendFeedbackDto } from './dto/send-feedback.dto.js';
import {
  FeedbackRepository,
  type ReviewApplication,
} from './feedback.repository.js';
import {
  type ApplicationSummaryResponse,
  type FeedbackResponse,
  type ReviewApplicationResponse,
  toApplicationSummaryResponse,
  toFeedbackResponses,
  toReviewApplicationResponse,
} from './mappers/feedback.mapper.js';
import {
  canGiveFeedback,
  type FeedbackTarget,
  isFeedbackTargetValid,
} from './rules/feedback-rules.js';

export interface ApplicationFeedback {
  application: ReviewApplicationResponse;
  feedback: FeedbackResponse[];
}

@Injectable()
export class FeedbackService {
  private readonly logger = new Logger(FeedbackService.name);

  /**
   * Creates the service for feedback business rules.
   * @param feedback - Repository for feedback data access
   * @param caseWorkers - Service that identifies the acting caseworker
   */
  constructor(
    private readonly feedback: FeedbackRepository,
    private readonly caseWorkers: CaseWorkersService,
  ) {}

  /**
   * Lists the submitted applications.
   * @returns The applications in the caseworker's list
   */
  async findApplications(): Promise<ApplicationSummaryResponse[]> {
    const applications = await this.feedback.getSubmittedApplications();
    return applications.map(toApplicationSummaryResponse);
  }

  /**
   * Finds a submitted application and the feedback on it.
   * @param applicationId - The case number of the application
   * @returns The application and its feedback
   * @throws NotFoundException if there is no such submitted application
   */
  async findByApplication(applicationId: string): Promise<ApplicationFeedback> {
    return toApplicationFeedback(
      await translateNotFound(
        applicationId,
        this.feedback.getSubmittedApplication(applicationId),
      ),
    );
  }

  /**
   * Sends all comments to the applicant and returns the application to them
   * for changes (UC-011).
   * @param dto - The application ID and the comments to send
   * @returns The application with its new status and all of its feedback
   * @throws NotFoundException if there is no such submitted application
   * @throws ConflictException if the application is not under review
   * @throws BadRequestException if a commented item is not on the application
   */
  async send(dto: SendFeedbackDto): Promise<ApplicationFeedback> {
    const employeeNumber = this.resolveCaseWorker();
    const application = await translateNotFound(
      dto.applicationId,
      this.feedback.send(
        {
          caseNumber: dto.applicationId,
          employeeNumber,
          comments: dto.comments.map(({ category, itemId, message }) => ({
            category,
            itemId: itemId ?? null,
            message: message.trim(),
          })),
        },
        (locked) => {
          this.assertUnderReview(locked);
          this.assertTargetsValid(locked, dto.comments);
        },
      ),
    );

    this.notifyApplicant(application);
    return toApplicationFeedback(application);
  }

  /**
   * Finds the caseworker who sends the feedback. Until login exists, feedback
   * is saved as the seeded demo caseworker when no demo actor is configured,
   * except in production.
   * TODO: Use the signed-in caseworker when login exists.
   * @returns The employee number of the caseworker
   * @throws ServiceUnavailableException in production without a caseworker
   */
  private resolveCaseWorker(): string {
    try {
      return this.caseWorkers.resolveDemoActor();
    } catch (error) {
      if (
        !(error instanceof ServiceUnavailableException) ||
        process.env.NODE_ENV === 'production'
      ) {
        throw error;
      }
      return demoCaseWorkerEmployeeNumber;
    }
  }

  /**
   * Ensures that the application may be sent back with feedback.
   * @param application - The application the feedback is about
   * @returns Nothing
   * @throws ConflictException if the status does not allow feedback
   */
  private assertUnderReview(application: ReviewApplication): void {
    if (!canGiveFeedback(application.status)) {
      throw new ConflictException({
        code: 'APPLICATION_NOT_IN_PROGRESS',
        message: 'Feedback can only be sent while the application is reviewed.',
      });
    }
  }

  /**
   * Ensures that every commented item is on the application.
   * @param application - The application the feedback is about
   * @param targets - What the comments are about
   * @returns Nothing
   * @throws BadRequestException if a commented item is not on the application
   */
  private assertTargetsValid(
    application: ReviewApplication,
    targets: FeedbackTarget[],
  ): void {
    const itemIds = {
      areas: application.areas.map(({ uuid }) => uuid),
      materials: (application.roadUsePermit?.materials ?? []).map(
        ({ uuid }) => uuid,
      ),
      actors: application.actors.map(({ uuid }) => uuid),
    };
    if (!targets.every((target) => isFeedbackTargetValid(target, itemIds))) {
      throw new BadRequestException({
        code: 'FEEDBACK_ITEM_NOT_FOUND',
        message: 'A commented item is not on the application.',
      });
    }
  }

  /**
   * Stands in for the mail to the applicant (UC-011).
   * TODO: Send a mail that links to the application when mail exists.
   * @param application - The application that was sent back
   * @returns Nothing
   */
  private notifyApplicant({
    caseNumber,
    applicantId,
  }: ReviewApplication): void {
    this.logger.log({
      action: 'application.notificationPlaceholder',
      message: 'Mail to the applicant is not implemented yet.',
      caseNumber,
      applicantId,
    });
  }
}

/**
 * Maps an application and its feedback to the API shape.
 * @param application - The stored application with its relations
 * @returns The application and its feedback
 */
function toApplicationFeedback(
  application: ReviewApplication,
): ApplicationFeedback {
  return {
    application: toReviewApplicationResponse(application),
    feedback: toFeedbackResponses(application),
  };
}

/**
 * Waits for a query and translates Prisma's not-found error.
 * @param applicationId - The case number of the application
 * @param query - The running query for the application
 * @returns The application
 * @throws NotFoundException if there is no such submitted application
 */
async function translateNotFound(
  applicationId: string,
  query: Promise<ReviewApplication>,
): Promise<ReviewApplication> {
  try {
    return await query;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2025'
    ) {
      throw new NotFoundException({
        code: 'APPLICATION_NOT_FOUND',
        message: `Application ${applicationId} was not found.`,
      });
    }
    throw error;
  }
}
