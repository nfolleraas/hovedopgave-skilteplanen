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
 * Converts the submitted form into Prisma create data for the application and permit.
 * @param dto - The submitted road-permit form
 * @param draftType - The saved application type before submission
 * @returns The application and permit create data
 */
export function mapCreateRoadPermit(
  dto: CreateRoadPermitDto,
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
    applicantReference: '', // TODO: Supply the applicant reference.
    type: isEvent
      ? ApplicationType.RoadUsePermitEvent
      : ApplicationType.RoadUsePermit,
    trafficChanges: [...new Set(selectedTrafficChanges)],
    accessWays: dto.roadMarking.accessWays.trim() || null,
    ...(dto.applicantId
      ? { applicant: { connect: { uuid: dto.applicantId } } }
      : {}),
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
    // Municipality, confirmation and extra company details have no matching
    // columns.
  };
}
