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
 * Maps a permit submission to persistence data with authenticated ownership and a snapshot of the submitted applicant details.
 * @param dto - The validated submitted form values.
 * @param applicantId - The authenticated applicant identifier.
 * @param municipalityId - The selected supported municipality identifier.
 * @returns The application and permit persistence data.
 */
export function mapCreateRoadPermit(
  dto: CreateRoadPermitDto,
  applicantId: string,
  municipalityId: number,
): CreateRoadPermitData {
  const { usageDetails } = dto;
  const startDate = new Date(usageDetails.startDate);
  const endDate = new Date(usageDetails.endDate);
  const isEvent = usageDetails.usage === 'Arrangement';
  const applicantAddress = dto.applicant.address1?.trim();
  const addressParts = applicantAddress?.match(/^(.*?)\s+(\d+\S*)$/);
  const selectedTrafficChanges = dto.roadMarking.trafficChanges.flatMap(
    (selection) => trafficChanges[selection],
  );

  return {
    title: dto.title,
    applicantReference: '', // TODO: Supply the applicant reference.
    type: isEvent
      ? ApplicationType.RoadUsePermitEvent
      : ApplicationType.RoadUsePermit,
    trafficChanges: [...new Set(selectedTrafficChanges)],
    accessWays: dto.roadMarking.accessWays.trim() || null,
    applicant: { connect: { uuid: applicantId } },
    municipality: { connect: { id: municipalityId } },
    roadPermitApplicant: {
      name: dto.applicant.name,
      phoneNumber: dto.applicant.companyPhone,
      email: dto.applicant.email,
      cvrNumber: dto.applicant.cvr,
      address: applicantAddress
        ? {
            street: addressParts?.[1] ?? applicantAddress,
            houseNumber: addressParts?.[2] ?? '',
            postalCode: dto.applicant.postalCode,
            city: dto.applicant.city,
          }
        : null,
    },
    // The areas are already saved on the draft through the areas API.
    // Contact-person placeholders are created when actors are saved.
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
