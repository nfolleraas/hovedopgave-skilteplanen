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
  'roadUsePermit' | 'applicant'
> & {
  roadUsePermit: {
    create: Omit<
      Prisma.RoadUsePermitCreateWithoutApplicationInput,
      'applicationId'
    >;
  };
};

/**
 * Maps a permit submission to persistence data without modifying draft ownership.
 * @param dto - The validated submitted form values.
 * @param municipalityId - The selected supported municipality identifier.
 * @param draftType - The saved application type before submission.
 * @returns The application and permit persistence data.
 */
export function mapCreateRoadPermit(
  dto: CreateRoadPermitDto,
  municipalityId: number,
  draftType: ApplicationType = ApplicationType.RoadUsePermit,
): CreateRoadPermitData {
  const { usageDetails } = dto;
  const startDate = new Date(usageDetails.startDate);
  const endDate = new Date(usageDetails.endDate);
  const isEvent = draftType === ApplicationType.RoadUsePermitEvent;
  const selectedTrafficChanges = dto.roadMarking.trafficChanges.flatMap(
    (selection) => trafficChanges[selection],
  );

  return {
    ...(dto.caseWorkerId
      ? { caseWorker: { connect: { employeeNumber: dto.caseWorkerId } } }
      : {}),
    title: dto.title,
    municipality: { connect: { id: municipalityId } },
    applicantReference: dto.applicantReference ?? '',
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
        eventStart: isEvent ? startDate : null,
        eventEnd: isEvent ? endDate : null,
        usage: usageTypes[usageDetails.usage],
        usageDescription:
          usageDetails.usage === 'Other' || usageDetails.usage === 'Andet'
            ? usageDetails.usageDescription?.trim() || null
            : null,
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
