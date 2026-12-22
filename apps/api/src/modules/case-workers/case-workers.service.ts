import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type {
  MunicipalityManager,
  Principal,
} from '../security/authorization/authorization.types.js';
import {
  type AssignedApplication,
  type CaseNotification,
  type CaseWorkerCreator,
  type CaseWorkerDetails,
  CaseWorkersRepository,
} from './case-workers.repository.js';
import type { CreateCaseWorkerDto } from './dto/create-case-worker.dto.js';
import type { UpdateCaseWorkerDto } from './dto/update-case-worker.dto.js';
import type { UpdateCaseWorkerProfileDto } from './dto/update-case-worker-profile.dto.js';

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
  if (
    data.name !== undefined &&
    (!namePattern.test(name) || !/\p{L}/u.test(name))
  ) {
    throw new BadRequestException('Invalid name');
  }

  const email = typeof data.email === 'string' ? data.email.trim() : '';
  if (data.email !== undefined && !emailPattern.test(email)) {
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
    ...(data.name !== undefined ? { name } : {}),
    ...(data.email !== undefined ? { email: email.toLowerCase() } : {}),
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
   * Loads a case worker within their current municipality.
   * @param principal - Account resolved by the authorization guard.
   * @returns The signed-in case worker's details.
   */
  async getProfile(principal: Principal): Promise<CaseWorkerDetails> {
    if (principal.actor !== 'CASE_WORKER') throw new ForbiddenException();
    const worker = await this.repository.findByMunicipality(
      principal.municipalityId,
      principal.subject,
    );
    if (!worker) throw new NotFoundException();
    return worker;
  }

  /**
   * Updates the case worker’s locally managed phone number.
   * @param principal - Account resolved by the authorization guard.
   * @param input - Validated contact changes.
   * @returns The saved case worker profile.
   */
  async updateProfile(
    principal: Principal,
    input: UpdateCaseWorkerProfileDto,
  ): Promise<CaseWorkerDetails> {
    if (principal.actor !== 'CASE_WORKER') throw new ForbiddenException();
    const result = await this.repository.updateProfile(
      principal.municipalityId,
      principal.subject,
      input.phoneNumber,
    );
    if (!result) throw new NotFoundException();
    return result;
  }

  /**
   * Returns read-only details for an assigned application.
   * @param employeeNumber - Signed-in caseworker employee number
   * @param municipalityId - The dashboard municipality
   * @param uuid - The notification identifier
   * @returns The application visible to the acting worker
   */
  async assignedApplication(
    employeeNumber: string,
    municipalityId: number,
    uuid: string,
  ): Promise<AssignedApplication> {
    const application = await this.repository.assignedApplication(
      employeeNumber,
      municipalityId,
      uuid,
    );
    if (!application)
      throw new NotFoundException('Ansøgningen blev ikke fundet');
    return application;
  }

  /**
   * Loads the acting caseworker's dashboard.
   * @param employeeNumber - Signed-in caseworker employee number
   * @param municipalityId - The dashboard municipality
   * @returns The current case notifications
   */
  async notifications(
    employeeNumber: string,
    municipalityId: number,
  ): Promise<CaseNotification[]> {
    return this.repository.notifications(employeeNumber, municipalityId);
  }

  /**
   * Records an opened notification for the acting caseworker.
   * @param employeeNumber - Signed-in caseworker employee number
   * @param municipalityId - The dashboard municipality
   * @param uuid - The opened notification
   * @returns Nothing
   */
  async markRead(
    employeeNumber: string,
    municipalityId: number,
    uuid: string,
  ): Promise<void> {
    if (
      !(await this.repository.markRead(employeeNumber, municipalityId, uuid))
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
    return this.listByMunicipality(municipalityId);
  }

  /**
   * Lists caseworkers for an authorized municipality.
   * @param municipalityId - The municipality selected by an administrator or verified for a superuser.
   * @returns The caseworkers in this municipality.
   */
  listByMunicipality(municipalityId: number): Promise<CaseWorkerDetails[]> {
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
   * Validates and creates a caseworker in the selected municipality.
   * @param manager - The authenticated administrator or municipal superuser.
   * @param data - The submitted caseworker details
   * @returns The created caseworker
   */
  async create(
    manager: MunicipalityManager,
    data: CreateCaseWorkerDto,
  ): Promise<CaseWorkerDetails> {
    if (typeof manager !== 'string')
      return this.saveNewCaseWorker(manager.municipalityId, data, {
        administratorId: manager.administratorId,
        firstSuperUser: false,
      });
    const municipalityId = await this.resolveSuperUserMunicipality(manager);

    return this.saveNewCaseWorker(municipalityId, data, {
      employeeNumber: manager,
    });
  }

  /**
   * Creates a municipality’s first superuser for an administrator.
   * @param municipalityId - The municipality receiving its first superuser
   * @param data - The submitted caseworker information
   * @param administratorId - Signed-in administrator identifier.
   * @returns The created superuser without password data
   */
  createFirstSuperUser(
    municipalityId: number,
    data: CreateCaseWorkerDto,
    administratorId: string,
  ): Promise<CaseWorkerDetails> {
    return this.saveNewCaseWorker(
      municipalityId,
      {
        ...data,
        isSuperUser: true,
      },
      { administratorId, firstSuperUser: true },
    );
  }

  /**
   * Validates caseworker details and saves the new caseworker.
   * @param municipalityId - The municipality receiving the caseworker
   * @param data - The submitted caseworker information
   * @param creator - The administrator or municipal superuser creating the account.
   * @returns The created caseworker without password data
   */
  private async saveNewCaseWorker(
    municipalityId: number,
    data: CreateCaseWorkerDto,
    creator: CaseWorkerCreator,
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

    if (!details.name || !details.email)
      throw new BadRequestException('Name and email are required');
    const result = await this.repository.create(creator, {
      employeeNumber,
      ...details,
      name: details.name,
      email: details.email,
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
   * Updates a caseworker in the selected municipality and logs the change.
   * @param manager - The authenticated administrator or municipal superuser.
   * @param employeeNumber - The selected caseworker’s employee number
   * @param data - The submitted caseworker details
   * @returns The updated caseworker
   */
  async update(
    manager: MunicipalityManager,
    employeeNumber: string,
    data: UpdateCaseWorkerDto,
  ): Promise<CaseWorkerDetails> {
    const details = validateDetails(data);
    if ('employeeNumber' in data) {
      throw new BadRequestException('Employee number cannot be changed');
    }

    const result = await this.repository.update(
      manager,
      employeeNumber,
      details,
    );
    if ('caseWorker' in result) {
      if (result.changed) {
        this.logger.log({
          action: 'caseWorker.updated',
          ...(typeof manager === 'string'
            ? { actorEmployeeNumber: manager }
            : manager),
          employeeNumber,
          timestamp: new Date().toISOString(),
        });
      }
      return result.caseWorker;
    }

    switch (result.conflict) {
      case 'managedIdentity':
        throw new ForbiddenException('Name and email are managed by Keycloak');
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
   * Deletes another caseworker in the selected municipality and logs the outcome.
   * @param manager - The authenticated administrator or municipal superuser.
   * @param employeeNumber - The selected caseworker’s employee number
   * @returns Nothing
   */
  async delete(
    manager: MunicipalityManager,
    employeeNumber: string,
  ): Promise<void> {
    const audit = {
      ...(typeof manager === 'string'
        ? { actorEmployeeNumber: manager }
        : manager),
      employeeNumber,
    };
    try {
      const result = await this.repository.delete(manager, employeeNumber);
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
