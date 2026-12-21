import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Application, Prisma } from '../../generated/prisma/client.js';
import {
  type AreaResponse,
  toAreaResponse,
} from '../areas/mappers/area.mapper.js';
import { RoadPermitService } from '../road-permit/road-permit.service.js';
import type { ApplicationReader } from './application-reader.js';
import {
  type ApplicationSummary,
  ApplicationsRepository,
} from './applications.repository.js';
import { CreateApplicationDto } from './dto/create-application.dto.js';
import { UpdateApplicationDto } from './dto/update-application.dto.js';

export type ApplicationScope = 'all' | 'mine';

export type ApplicationIdentity = Pick<Application, 'caseNumber' | 'status'>;

export interface ApplicationDetail extends ApplicationIdentity {
  type: Application['type'];
  canEdit: boolean;
  summaryOnly: boolean;
  formValues: Prisma.JsonValue;
  areas: Array<AreaResponse & { city: string | null }>;
}

@Injectable()
export class ApplicationsService {
  /**
   * Connects application access rules and permit operations.
   * @param applications - The application repository
   * @param permits - The permit service
   * @returns The application service
   */
  constructor(
    private readonly applications: ApplicationsRepository,
    private readonly permits: RoadPermitService,
  ) {}

  create(createApplicationDto: CreateApplicationDto): string {
    return `This action adds a new application ${createApplicationDto}`;
  }
  findAll(): string {
    return `This action returns all applications`;
  }
  findOne(id: number): string {
    return `This action returns a #${id} application`;
  }
  update(id: number, updateApplicationDto: UpdateApplicationDto): string {
    return `This action updates a #${id} application ${updateApplicationDto}`;
  }
  remove(id: number): string {
    return `This action removes a #${id} application`;
  }

  /**
   * Resolves access using current database membership rather than client claims.
   * @param reader - The authenticated reader
   * @param mine - Whether to restrict to the reader's submissions
   * @returns The authorized database predicate
   */
  private async access(
    reader: ApplicationReader,
    mine: boolean,
  ): Promise<Prisma.ApplicationWhereInput> {
    if (reader.employeeNumber && !mine) {
      const worker = await this.applications.findCaseworker(
        reader.employeeNumber,
      );
      if (!worker) throw new UnauthorizedException();
      return { municipalityId: worker.municipalityId };
    }
    if (!reader.applicantId) return { caseNumber: { in: [] } };
    const applicant = await this.applications.findActiveApplicant(
      reader.applicantId,
    );
    if (!applicant) throw new UnauthorizedException();
    return { applicantId: applicant.uuid };
  }

  /**
   * Lists applications within the reader's authorized scope.
   * @param reader - The authenticated reader
   * @param mine - Whether to restrict to own submissions
   * @returns Authorized application summaries
   */
  async list(
    reader: ApplicationReader,
    mine: boolean,
  ): Promise<ApplicationSummary[]> {
    return this.applications.list(await this.access(reader, mine));
  }

  /**
   * Lists the scope choices available to a verified reader.
   * @param reader - The authenticated reader
   * @returns Own submissions for applicants, or both scopes for caseworkers
   */
  async scopes(reader: ApplicationReader): Promise<ApplicationScope[]> {
    await this.access(reader, false);
    return reader.employeeNumber ? ['all', 'mine'] : ['mine'];
  }

  /**
   * Loads draft values or reconstructs submitted values within the access scope.
   * @param reader - The authenticated reader
   * @param caseNumber - The requested case number
   * @returns Authorized form values, editing permission, and the viewing mode
   */
  async detail(
    reader: ApplicationReader,
    caseNumber: string,
  ): Promise<ApplicationDetail> {
    const application = await this.applications.detail(
      await this.access(reader, false),
      caseNumber,
    );
    if (!application)
      throw new NotFoundException('Ansøgningen blev ikke fundet.');
    const permit = application.roadUsePermit;
    const area = application.areas[0];
    const editable =
      application.status === 'Draft' || application.status === 'ChangeRequired';
    const canEdit =
      editable &&
      Boolean(
        reader.applicantId && reader.applicantId === application.applicantId,
      );
    const formValues =
      editable && application.roadPermitDraft !== null
        ? application.roadPermitDraft
        : permit
          ? {
              title: application.title,
              municipalityName: application.municipality?.name ?? null,
              materials: permit.materials.map(
                /**
                 * Adapts a persisted material to its form values.
                 * @param material - The saved material
                 * @returns The material form values
                 */
                (material) => ({
                  id: material.uuid,
                  type: material.type,
                  quantity: material.amount,
                  notes: material.description,
                }),
              ),
              usageDetails: {
                usage: permit.isEvent
                  ? 'Arrangement'
                  : permit.usage === 'Construction'
                    ? 'Byggearbejde'
                    : 'Andet',
                startDate: permit.startDate.toISOString().slice(0, 10),
                endDate: permit.endDate.toISOString().slice(0, 10),
                road: area?.roadName ?? '',
                houseNumberFrom: area?.houseNumberFrom ?? '',
                houseNumberTo: area?.houseNumberTo ?? '',
                postalCode: area?.postalCode ?? '',
                city: area?.city ?? '',
                locationDescription: area?.alternativeDescription ?? '',
              },
              roadMarking: {
                trafficChanges: application.trafficChanges,
                accessWays: application.accessWays ?? '',
                trafficPrecautions: application.trafficCalmingMeasures.map(
                  /**
                   * Adapts a persisted traffic precaution to its form values.
                   * @param measure - The saved traffic precaution
                   * @returns The precaution form values
                   */
                  (measure) => ({
                    type: measure.type,
                    protectionLevel: measure.protectionLevel,
                    scope:
                      measure.scope === 'Both'
                        ? 'Begge'
                        : measure.scope === 'FollowingTraffic'
                          ? 'Bagfrakommende trafik'
                          : 'Forbipasserende trafik',
                    description: measure.description,
                  }),
                ),
              },
            }
          : null;
    return {
      caseNumber: application.caseNumber,
      type: application.type,
      status: application.status,
      canEdit,
      summaryOnly:
        !canEdit &&
        !reader.employeeNumber &&
        formValues !== null &&
        application.type !== 'ExcavationPermit',
      formValues,
      areas: application.areas.map(
        /**
         * Includes the saved city alongside the standard area details.
         * @param area - The saved area with its relations
         * @returns The area information shown in the application summary
         */
        (area) => ({ ...toAreaResponse(area), city: area.city }),
      ),
    };
  }

  /**
   * Requires ownership and changes-required status before accepting corrections.
   * @param identity - The authenticated reader
   * @param id - The requested case number
   * @returns The authenticated applicant identity
   */
  private async revisionOwner(
    identity: ApplicationReader,
    id: string,
  ): Promise<string> {
    const application = await this.detail(identity, id);
    if (
      !identity.applicantId ||
      !application.canEdit ||
      application.status !== 'ChangeRequired'
    )
      throw new ForbiddenException('Ansøgningen kan ikke ændres.');
    return identity.applicantId;
  }

  /**
   * Saves the owner's unfinished corrections without submitting them.
   * @param identity - The authenticated reader
   * @param id - The application case number
   * @param input - Untrusted form values
   * @returns The saved application identity
   */
  async saveRevision(
    identity: ApplicationReader,
    id: string,
    input: unknown,
  ): Promise<ApplicationIdentity> {
    return this.permits.saveRevision(
      id,
      input,
      await this.revisionOwner(identity, id),
    );
  }

  /**
   * Resubmits the owner's corrected application for processing.
   * @param identity - The authenticated reader
   * @param id - The application case number
   * @param input - Untrusted submission values
   * @returns The submitted application identity
   */
  async resubmit(
    identity: ApplicationReader,
    id: string,
    input: unknown,
  ): Promise<ApplicationIdentity> {
    return this.permits.submit(
      id,
      input,
      await this.revisionOwner(identity, id),
    );
  }
}
