import type { Prisma } from '../../../generated/prisma/client.js';
import {
  ApplicationType,
  TrafficCalmingMeasureType,
} from '../../../generated/prisma/enums.js';
import type { CreateRoadPermitDto } from '../dto/create-road-permit.dto.js';
import {
  materialTypes,
  trafficChanges,
  trafficScopes,
  usageTypes,
} from '../road-permit-options.js';

export type CreateRoadPermitData = Omit<
  Prisma.ApplicationCreateInput,
  'roadUsePermit'
> & {
  roadUsePermit: {
    create: Omit<
      Prisma.RoadUsePermitCreateWithoutApplicationInput,
      'applicationId'
    >;
  };
};

/**
 * Maps the submitted form to application, traffic calming, and permit data.
 * @param dto - The submitted road permit form
 * @param municipalityId - The selected municipality's existing identifier
 * @returns The application data and the nested road use permit
 */
export function mapCreateRoadPermit(
  dto: CreateRoadPermitDto,
  municipalityId: number,
): CreateRoadPermitData {
  const { usageDetails } = dto;
  const startDate = new Date(usageDetails.startDate);
  const endDate = new Date(usageDetails.endDate);
  const isEvent = usageDetails.usage === 'Arrangement';
  const selectedTrafficChanges = dto.roadMarking.trafficChanges.flatMap(
    (selection) => trafficChanges[selection],
  );

  return {
    ...(dto.caseWorkerId
      ? { caseWorker: { connect: { employeeNumber: dto.caseWorkerId } } }
      : {}),
    ...(dto.applicantId
      ? { applicant: { connect: { uuid: dto.applicantId } } }
      : {}),
    title: dto.title,
    municipality: { connect: { id: municipalityId } },
    applicantReference: '', // TODO: Supply the applicant reference.
    type: isEvent
      ? ApplicationType.RoadUsePermitEvent
      : ApplicationType.RoadUsePermit,
    trafficChanges: [...new Set(selectedTrafficChanges)],
    accessWays: dto.roadMarking.accessWays.trim() || null,
    // Areas and actor contacts are persisted separately from the permit.
    trafficCalmingMeasures: {
      create: dto.roadMarking.trafficPrecautions.map((measure) => ({
        type: measure.type as TrafficCalmingMeasureType,
        protectionLevel: measure.protectionLevel,
        scope: trafficScopes[measure.scope],
        description: measure.description,
      })),
    },
    roadUsePermit: {
      create: {
        isEvent,
        startDate,
        endDate,
        eventStart: startDate,
        eventEnd: endDate,
        usage: usageTypes[usageDetails.usage],
        materials: {
          create: dto.materials.map((material) => ({
            type: materialTypes[material.type],
            amount: material.quantity,
            description: material.notes,
          })),
        },
      },
    },
    // Confirmation and extra company details have no matching columns.
  };
}
