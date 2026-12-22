import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Application, Prisma } from '../../generated/prisma/client.js';
import {
  type AreaResponse,
  toAreaResponse,
} from '../areas/mappers/area.mapper.js';
import { RoadPermitService } from '../road-permit/road-permit.service.js';
import { AuthorizationService } from '../security/authorization/authorization.service.js';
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
   * @param authorization - Shared request authorization and resource scope
   * @returns The application service
   */
  constructor(
    private readonly applications: ApplicationsRepository,
    private readonly permits: RoadPermitService,
    private readonly authorization: AuthorizationService,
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
   * Lists applications within the current session’s resource scope.
   * @param mine - Whether to restrict to the signed-in applicant’s submissions
   * @returns Authorized application summaries
   */
  async list(mine: boolean): Promise<ApplicationSummary[]> {
    const scope = this.authorization.applicationScope();
    if (mine && this.authorization.principal().actor !== 'APPLICANT') {
      return [];
    }
    return this.applications.list(scope);
  }

  /**
   * Lists the scope choices available to the signed-in actor.
   * @returns The application scopes offered to that actor
   */
  async scopes(): Promise<ApplicationScope[]> {
    const { actor } = this.authorization.principal();
    if (actor === 'APPLICANT') return ['mine'];
    if (actor === 'CASE_WORKER') return ['all', 'mine'];
    return ['all'];
  }

  /**
   * Loads draft values or reconstructs submitted values within the access scope.
   * @param caseNumber - The requested case number
   * @returns Authorized form values, editing permission, and the viewing mode
   */
  async detail(caseNumber: string): Promise<ApplicationDetail> {
    const application = await this.applications.detail(
      this.authorization.applicationScope(),
      caseNumber,
    );
    if (!application)
      throw new NotFoundException('Ansøgningen blev ikke fundet.');
    const permit = application.roadUsePermit;
    const area = application.areas[0];
    const editable =
      application.status === 'Draft' || application.status === 'ChangeRequired';
    const principal = this.authorization.principal();
    const canEdit =
      editable &&
      principal.actor === 'APPLICANT' &&
      principal.subject === application.applicantId;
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
        principal.actor !== 'CASE_WORKER' &&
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
   * @param id - The requested case number
   * @returns The authenticated applicant identity
   */
  private async revisionOwner(id: string): Promise<string> {
    const applicantId = this.authorization.applicantId();
    const application = await this.detail(id);
    if (!application.canEdit || application.status !== 'ChangeRequired')
      throw new ForbiddenException('Ansøgningen kan ikke ændres.');
    return applicantId;
  }

  /**
   * Saves the owner's unfinished corrections without submitting them.
   * @param id - The application case number
   * @param input - Untrusted form values
   * @returns The saved application identity
   */
  async saveRevision(id: string, input: unknown): Promise<ApplicationIdentity> {
    return this.permits.saveRevision(id, input, await this.revisionOwner(id));
  }

  /**
   * Resubmits the owner's corrected application for processing.
   * @param id - The application case number
   * @param input - Untrusted submission values
   * @returns The submitted application identity
   */
  async resubmit(id: string, input: unknown): Promise<ApplicationIdentity> {
    return this.permits.submit(id, input, await this.revisionOwner(id));
  }
}
