import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  type AssignedApplication,
  type CaseNotification,
  type CaseWorkerDetails,
  CaseWorkersRepository,
} from './case-workers.repository.js';
import type { CreateCaseWorkerDto } from './dto/create-case-worker.dto.js';
import type { UpdateCaseWorkerDto } from './dto/update-case-worker.dto.js';

const unprovisionedPasswordHash = 'unprovisioned';
const employeeNumberPattern = /^[a-zA-Z0-9]{1,10}$/;
const namePattern = /^[\p{L}\p{M} '\u2019-]+$/u;
const emailPattern =
  /^[a-zA-Z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-zA-Z0-9!#$%&'*+/=?^_`{|}~-]+)*@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

/**
 * Validates and normalizes the fields shared by creation and update.
 * @param data - The submitted caseworker details
 * @returns The normalized caseworker details
 */
function validateDetails(data: UpdateCaseWorkerDto): UpdateCaseWorkerDto {
  const name =
    typeof data?.name === 'string' ? data.name.trim().normalize('NFC') : '';
  if (!namePattern.test(name) || !/\p{L}/u.test(name)) {
    throw new BadRequestException('Invalid name');
  }

  const email = typeof data.email === 'string' ? data.email.trim() : '';
  if (!emailPattern.test(email)) {
    throw new BadRequestException('Invalid email address');
  }

  if (
    typeof data.phoneNumber !== 'string' ||
    !/^\d{8}$/.test(data.phoneNumber)
  ) {
    throw new BadRequestException('Phone number must contain eight digits');
  }

  if (typeof data.isSuperUser !== 'boolean') {
    throw new BadRequestException('Invalid superuser setting');
  }

  return {
    name,
    email: email.toLowerCase(),
    phoneNumber: data.phoneNumber,
    isSuperUser: data.isSuperUser,
  };
}

@Injectable()
export class CaseWorkersService {
  private readonly logger = new Logger(CaseWorkersService.name);

  /**
   * Injects the repository used for permission checks and persistence.
   * @param repository - The caseworker data repository
   * @returns Nothing
   */
  constructor(private readonly repository: CaseWorkersRepository) {}

  /**
   * Returns read-only details for an assigned application.
   * @param municipalityId - The dashboard municipality
   * @param uuid - The notification identifier
   * @returns The application visible to the acting worker
   */
  async assignedApplication(
    municipalityId: number,
    uuid: string,
  ): Promise<AssignedApplication> {
    const application = await this.repository.assignedApplication(
      this.resolveDemoActor(),
      municipalityId,
      uuid,
    );
    if (!application)
      throw new NotFoundException('Ansøgningen blev ikke fundet');
    return application;
  }

  /**
   * Loads the acting caseworker's dashboard.
   * @param municipalityId - The dashboard municipality
   * @returns The current case notifications
   */
  async notifications(municipalityId: number): Promise<CaseNotification[]> {
    return this.repository.notifications(
      this.resolveDemoActor(),
      municipalityId,
    );
  }

  /**
   * Records an opened notification for the acting caseworker.
   * @param municipalityId - The dashboard municipality
   * @param uuid - The opened notification
   * @returns Nothing
   */
  async markRead(municipalityId: number, uuid: string): Promise<void> {
    if (
      !(await this.repository.markRead(
        this.resolveDemoActor(),
        municipalityId,
        uuid,
      ))
    ) {
      throw new NotFoundException('Notifikationen blev ikke fundet');
    }
  }

  /**
   * Lists the caseworkers in the acting superuser’s municipality.
   * @param actorEmployeeNumber - The acting superuser’s employee number
   * @returns The caseworkers in the superuser’s municipality
   */
  async findAll(actorEmployeeNumber: string): Promise<CaseWorkerDetails[]> {
    const municipalityId =
      await this.resolveSuperUserMunicipality(actorEmployeeNumber);
    return this.repository.findAllByMunicipality(municipalityId);
  }

  /**
   * Retrieves caseworker details within the acting superuser’s municipality.
   * @param actorEmployeeNumber - The acting superuser’s employee number
   * @param employeeNumber - The selected caseworker’s employee number
   * @returns The selected caseworker
   */
  async findOne(
    actorEmployeeNumber: string,
    employeeNumber: string,
  ): Promise<CaseWorkerDetails> {
    const municipalityId =
      await this.resolveSuperUserMunicipality(actorEmployeeNumber);
    const caseWorker = await this.repository.findByMunicipality(
      municipalityId,
      employeeNumber,
    );
    if (!caseWorker) {
      throw new NotFoundException('Caseworker not found in this municipality');
    }

    return caseWorker;
  }

  /**
   * Validates and creates a caseworker in the superuser’s municipality.
   * @param actorEmployeeNumber - The acting superuser’s employee number
   * @param data - The submitted caseworker details
   * @returns The created caseworker
   */
  async create(
    actorEmployeeNumber: string,
    data: CreateCaseWorkerDto,
  ): Promise<CaseWorkerDetails> {
    const municipalityId =
      await this.resolveSuperUserMunicipality(actorEmployeeNumber);

    return this.saveNewCaseWorker(municipalityId, data, actorEmployeeNumber);
  }

  /**
   * Creates a municipality’s first superuser in the local development flow.
   * @param municipalityId - The municipality receiving its first superuser
   * @param data - The submitted caseworker information
   * @returns The created superuser without password data
   */
  createFirstSuperUser(
    municipalityId: number,
    data: CreateCaseWorkerDto,
  ): Promise<CaseWorkerDetails> {
    return this.saveNewCaseWorker(municipalityId, {
      ...data,
      isSuperUser: true,
    });
  }

  /**
   * Validates caseworker details and saves the new caseworker.
   * @param municipalityId - The municipality receiving the caseworker
   * @param data - The submitted caseworker information
   * @param actorEmployeeNumber - The acting superuser in the regular flow
   * @returns The created caseworker without password data
   */
  private async saveNewCaseWorker(
    municipalityId: number,
    data: CreateCaseWorkerDto,
    actorEmployeeNumber?: string,
  ): Promise<CaseWorkerDetails> {
    const employeeNumber =
      typeof data?.employeeNumber === 'string'
        ? data.employeeNumber.trim()
        : '';
    if (!employeeNumberPattern.test(employeeNumber)) {
      throw new BadRequestException(
        'Employee number must contain 1 to 10 ASCII letters or digits',
      );
    }

    const details = validateDetails(data);

    const result = await this.repository.create(actorEmployeeNumber, {
      employeeNumber,
      ...details,
      // This marker is not a password hash and cannot be used to sign in.
      passwordHash: unprovisionedPasswordHash,
      municipalityId,
    });

    if ('caseWorker' in result) {
      return result.caseWorker;
    }

    if (result.conflict === 'forbidden') {
      throw new ForbiddenException('Superuser access is required');
    }

    if (result.conflict === 'municipalityNotFound') {
      throw new NotFoundException('Kommunen blev ikke fundet');
    }

    if (result.conflict === 'superUserExists') {
      throw new ConflictException({
        code: 'superUserExists',
        message: 'Kommunen har allerede en superbruger.',
      });
    }

    if (result.conflict === 'employeeNumber') {
      throw new ConflictException({
        code: 'duplicateEmployeeNumber',
        message: 'Employee number already exists',
      });
    }

    throw new ConflictException({
      code: 'duplicateEmail',
      message:
        'A caseworker with this email already exists in this municipality',
    });
  }

  /**
   * Updates a caseworker in the actor’s municipality and logs the change.
   * @param actorEmployeeNumber - The acting superuser’s employee number
   * @param employeeNumber - The selected caseworker’s employee number
   * @param data - The submitted caseworker details
   * @returns The updated caseworker
   */
  async update(
    actorEmployeeNumber: string,
    employeeNumber: string,
    data: UpdateCaseWorkerDto,
  ): Promise<CaseWorkerDetails> {
    const details = validateDetails(data);
    if ('employeeNumber' in data) {
      throw new BadRequestException('Employee number cannot be changed');
    }

    const result = await this.repository.update(
      actorEmployeeNumber,
      employeeNumber,
      details,
    );
    if ('caseWorker' in result) {
      if (result.changed) {
        this.logger.log({
          action: 'caseWorker.updated',
          actorEmployeeNumber,
          employeeNumber,
          timestamp: new Date().toISOString(),
        });
      }
      return result.caseWorker;
    }

    switch (result.conflict) {
      case 'forbidden':
        throw new ForbiddenException('Superuser access is required');
      case 'notFound':
        throw new NotFoundException(
          'Caseworker not found in this municipality',
        );
      case 'lastSuperUser':
        throw new ConflictException({
          code: 'lastSuperUser',
          message: 'The municipality must retain a superuser',
        });
      case 'email':
        throw new ConflictException({
          code: 'duplicateEmail',
          message:
            'A caseworker with this email already exists in this municipality',
        });
    }
  }

  /**
   * Deletes another caseworker in the actor’s municipality and logs the outcome.
   * @param actorEmployeeNumber - The acting superuser’s employee number
   * @param employeeNumber - The selected caseworker’s employee number
   * @returns Nothing
   */
  async delete(
    actorEmployeeNumber: string,
    employeeNumber: string,
  ): Promise<void> {
    const audit = {
      actorEmployeeNumber,
      employeeNumber,
    };
    try {
      const result = await this.repository.delete(
        actorEmployeeNumber,
        employeeNumber,
      );
      if ('releasedCases' in result) {
        this.logger.log({
          action: 'caseWorker.deleted',
          ...audit,
          releasedCases: result.releasedCases,
          timestamp: new Date().toISOString(),
        });
        return;
      }

      this.logger.warn({
        action: 'caseWorker.deleteRejected',
        ...audit,
        reason: result.conflict,
        timestamp: new Date().toISOString(),
      });
      switch (result.conflict) {
        case 'forbidden':
          throw new ForbiddenException(
            'A superuser can only delete another caseworker',
          );
        case 'notFound':
          throw new NotFoundException(
            'Caseworker not found in this municipality',
          );
        case 'lastCaseWorker':
          throw new ConflictException(
            'The municipality must retain a caseworker',
          );
        case 'lastSuperUser':
          throw new ConflictException(
            'The municipality must retain a superuser',
          );
      }
    } catch (error) {
      if (
        !(
          error instanceof ForbiddenException ||
          error instanceof NotFoundException ||
          error instanceof ConflictException
        )
      ) {
        this.logger.error({
          action: 'caseWorker.deleteFailed',
          ...audit,
          timestamp: new Date().toISOString(),
        });
      }
      throw error;
    }
  }

  /**
   * Authorizes the demo actor to access the requested municipality.
   * @param municipalityId - The requested municipality identifier
   * @returns The authorized superuser’s employee number
   */
  async requireOwnMunicipality(municipalityId: number): Promise<string> {
    const employeeNumber = this.resolveDemoActor();
    const ownMunicipalityId =
      await this.resolveSuperUserMunicipality(employeeNumber);
    if (municipalityId !== ownMunicipalityId) {
      throw new NotFoundException('Kommunen blev ikke fundet');
    }
    return employeeNumber;
  }

  /**
   * Resolves a server-configured actor only in development and tests.
   * @returns The configured demo employee number
   */
  resolveDemoActor(): string {
    const environment = process.env.NODE_ENV;
    const employeeNumber = process.env.CASE_WORKER_DEMO_EMPLOYEE_NUMBER?.trim();

    if (
      (environment !== 'development' && environment !== 'test') ||
      !employeeNumber
    ) {
      throw new ServiceUnavailableException(
        'Caseworker actor is not configured',
      );
    }

    return employeeNumber;
  }

  /**
   * Resolves the municipality after checking the actor’s superuser status.
   * @param employeeNumber - The selected caseworker’s employee number
   * @returns The acting superuser’s municipality identifier
   */
  private async resolveSuperUserMunicipality(
    employeeNumber: string,
  ): Promise<number> {
    const actor = await this.repository.findActor(employeeNumber);
    if (!actor?.isSuperUser) {
      throw new ForbiddenException('Superuser access is required');
    }

    return actor.municipalityId;
  }
}
