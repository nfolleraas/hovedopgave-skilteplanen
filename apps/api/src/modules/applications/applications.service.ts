import {
  ConflictException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Status } from '../../generated/prisma/enums.js';
import { AuthorizationService } from '../security/authorization/authorization.service.js';
import {
  ApplicationsRepository,
  type DecisionTarget,
} from './applications.repository.js';
import {
  type ApplicationDecisionResponse,
  type ApplicationDetailsResponse,
  type ApplicationSummaryResponse,
  toApplicationDetailsResponse,
  toApplicationSummaryResponse,
} from './mappers/application.mapper.js';
import {
  type ApplicationDecision,
  canDecideApplication,
  getDecisionAuditAction,
  isVisibleToCaseWorker,
  reviewListStatuses,
} from './rules/application-decision-rules.js';

@Injectable()
export class ApplicationsService {
  private readonly logger = new Logger(ApplicationsService.name);

  /**
   * Injects the repository and the caller's authorization.
   * @param applications - The application data repository
   * @param authorization - The current caller's access scope
   * @returns Nothing
   */
  constructor(
    private readonly applications: ApplicationsRepository,
    private readonly authorization: AuthorizationService,
  ) {}

  /**
   * Lists the applications that wait for a decision or have been approved or
   * rejected in the caseworker's municipality (UC-008 step 1).
   * @returns The submitted applications
   */
  async findSubmitted(): Promise<ApplicationSummaryResponse[]> {
    const applications = await this.applications.findAllByStatuses(
      reviewListStatuses,
      this.authorization.applicationScope(),
    );
    return applications.map(toApplicationSummaryResponse);
  }

  /**
   * Loads a submitted application for review (UC-008 steps 2–4).
   * @param caseNumber - The application's case number
   * @returns The application details
   */
  async findOne(caseNumber: string): Promise<ApplicationDetailsResponse> {
    const application = await this.applications.findDetails(
      caseNumber,
      this.authorization.applicationScope(),
    );
    if (!application || !isVisibleToCaseWorker(application.status)) {
      throw applicationNotFound(caseNumber);
    }

    return toApplicationDetailsResponse(application);
  }

  /**
   * Approves a submitted application (UC-008 steps 6–10).
   * @param caseNumber - The application's case number
   * @returns The application's new status
   */
  approve(caseNumber: string): Promise<ApplicationDecisionResponse> {
    return this.decide(caseNumber, Status.Approved);
  }

  /**
   * Rejects a submitted application (UC-008 A1).
   * @param caseNumber - The application's case number
   * @returns The application's new status
   */
  reject(caseNumber: string): Promise<ApplicationDecisionResponse> {
    return this.decide(caseNumber, Status.Rejected);
  }

  /**
   * Checks the preconditions, registers the decision with its audit entry,
   * and notifies the applicant. A failure before the decision is saved leaves
   * the status unchanged and is logged (UC-008 F2, F3). A failure after it is
   * saved is logged separately and does not fail the request.
   * @param caseNumber - The application's case number
   * @param decision - Approved or Rejected
   * @returns The application's new status
   */
  private async decide(
    caseNumber: string,
    decision: ApplicationDecision,
  ): Promise<ApplicationDecisionResponse> {
    const action = getDecisionAuditAction(decision);
    const application = await this.registerDecision(
      caseNumber,
      decision,
      action,
    );
    try {
      this.logDecision(action, application, decision);
      this.notifyApplicant(application, decision);
    } catch (error) {
      this.logPostCommitFailure(action, caseNumber, error);
    }

    return { caseNumber, status: decision };
  }

  /**
   * Checks the preconditions and saves the decision with its audit entry.
   * Any failure is logged as an unregistered decision and rethrown.
   * @param caseNumber - The application's case number
   * @param decision - Approved or Rejected
   * @param action - The audit action to register
   * @returns The application the decision was saved for
   */
  private async registerDecision(
    caseNumber: string,
    decision: ApplicationDecision,
    action: string,
  ): Promise<DecisionTarget> {
    try {
      const application = await this.getDecisionTarget(caseNumber);
      const registered = await this.applications.decide({
        caseNumber,
        fromStatus: application.status,
        decision,
        auditLog: {
          action,
          actorEmployeeNumber: this.authorization.principal().subject,
          targetApplicantId: application.applicantId,
          details: { caseNumber, type: application.type, decision },
        },
      });
      // Another caseworker decided the application after it was checked.
      if (!registered) {
        throw applicationAlreadyDecided(caseNumber);
      }

      return application;
    } catch (error) {
      this.logFailedDecision(action, caseNumber, error);
      throw error;
    }
  }

  /**
   * Loads the application and checks that it waits for a decision.
   * @param caseNumber - The application's case number
   * @returns The application to decide
   */
  private async getDecisionTarget(caseNumber: string): Promise<DecisionTarget> {
    const application = await this.applications.findDecisionTarget(
      caseNumber,
      this.authorization.applicationScope(),
    );
    if (!application || !isVisibleToCaseWorker(application.status)) {
      throw applicationNotFound(caseNumber);
    }
    if (!canDecideApplication(application.status)) {
      throw applicationAlreadyDecided(caseNumber);
    }

    return application;
  }

  /**
   * Logs a registered decision in the console (UC-008 step 10, A1 step 5).
   * @param action - The registered audit action
   * @param application - The decided application
   * @param decision - Approved or Rejected
   * @returns Nothing
   */
  private logDecision(
    action: string,
    application: DecisionTarget,
    decision: ApplicationDecision,
  ): void {
    this.logger.log({
      action,
      employeeNumber: this.authorization.principal().subject,
      caseNumber: application.caseNumber,
      type: application.type,
      decision,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Stands in for the mail to the applicant (UC-008 step 9 and A1 step 4).
   * TODO: Send the mail when the notification feature exists.
   * @param application - The decided application
   * @param decision - Approved or Rejected
   * @returns Nothing
   */
  private notifyApplicant(
    application: DecisionTarget,
    decision: ApplicationDecision,
  ): void {
    this.logger.log({
      action: 'application.notificationPlaceholder',
      message: 'Mail to the applicant is not implemented yet.',
      caseNumber: application.caseNumber,
      applicantId: application.applicantId,
      decision,
    });
  }

  /**
   * Logs a decision that was not registered. Expected rejections are
   * warnings; unexpected failures are errors.
   * @param action - The audit action that was attempted
   * @param caseNumber - The application's case number
   * @param error - The reason the decision failed
   * @returns Nothing
   */
  private logFailedDecision(
    action: string,
    caseNumber: string,
    error: unknown,
  ): void {
    const entry = {
      action: `${action}.failed`,
      caseNumber,
      timestamp: new Date().toISOString(),
    };
    if (error instanceof HttpException) {
      this.logger.warn({ ...entry, reason: error.message });
      return;
    }

    this.logger.error(entry, error instanceof Error ? error.stack : undefined);
  }

  /**
   * Logs a failure that happened after the decision was saved. The decision
   * stays registered, so the entry does not describe it as failed.
   * @param action - The registered audit action
   * @param caseNumber - The application's case number
   * @param error - The reason the follow-up step failed
   * @returns Nothing
   */
  private logPostCommitFailure(
    action: string,
    caseNumber: string,
    error: unknown,
  ): void {
    this.logger.error(
      {
        action: `${action}.postCommitFailed`,
        caseNumber,
        message: 'The decision was registered, but a follow-up step failed.',
        timestamp: new Date().toISOString(),
      },
      error instanceof Error ? error.stack : undefined,
    );
  }
}

/**
 * Builds the error for a missing or unsubmitted application (UC-008 F1).
 * @param caseNumber - The requested case number
 * @returns The 404 exception
 */
function applicationNotFound(caseNumber: string): NotFoundException {
  return new NotFoundException({
    code: 'APPLICATION_NOT_FOUND',
    message: `Application ${caseNumber} was not found.`,
  });
}

/**
 * Builds the error for an application that no longer waits for a decision.
 * @param caseNumber - The requested case number
 * @returns The 409 exception
 */
function applicationAlreadyDecided(caseNumber: string): ConflictException {
  return new ConflictException({
    code: 'APPLICATION_NOT_DECIDABLE',
    message: `Application ${caseNumber} is not waiting for a decision.`,
  });
}
