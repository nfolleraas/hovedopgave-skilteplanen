import {
  MaterialType,
  TrafficCalmingMeasureScope,
  TrafficChange,
  Usage,
} from '../../generated/prisma/enums.js';

export type RoadPermitType = 'roadPermit' | 'roadPermitEvent';

const usageCategories: Record<Usage, RoadPermitType | 'both'> = {
  [Usage.AsphaltWork]: 'roadPermit',
  [Usage.Construction]: 'roadPermit',
  [Usage.Renovation]: 'roadPermit',
  [Usage.MaterialSpace]: 'roadPermit',
  [Usage.StreetFurnitureInstallation]: 'roadPermit',
  [Usage.BannerInstallation]: 'roadPermit',
  [Usage.SignInstallment]: 'roadPermit',
  [Usage.MarketStand]: 'roadPermitEvent',
  [Usage.OutdoorServing]: 'roadPermitEvent',
  [Usage.WaterDischarge]: 'roadPermit',
  [Usage.ProductDisplay]: 'roadPermitEvent',
  [Usage.Other]: 'both',
};

/**
 * Filters Prisma usage values by the requested permit category.
 * @param roadPermitType - The ordinary or event permit category
 * @returns The allowed usage values in schema order
 */
export function usagesForPermit(roadPermitType: RoadPermitType): Usage[] {
  return Object.values(Usage).filter(
    (usage) =>
      usageCategories[usage] === 'both' ||
      usageCategories[usage] === roadPermitType,
  );
}

export const usageTypes: Readonly<Record<string, Usage>> = {
  ...Usage,
  // Accept earlier drafts without offering their legacy values on new permits.
  Byggearbejde: Usage.Construction,
  Arrangement: Usage.Other,
  Andet: Usage.Other,
};

export const materialTypes: Readonly<Record<string, MaterialType>> =
  MaterialType;

export const roadPermitTrafficChanges = Object.values(TrafficChange).filter(
  (change) => change !== TrafficChange.TrafficLight,
);

// Accept values sent by older clients and stored in existing drafts.
export const trafficChanges: Readonly<
  Record<string, TrafficChange | TrafficChange[]>
> = {
  ...Object.fromEntries(
    roadPermitTrafficChanges.map((change) => [change, change]),
  ),
  'Hastighedsbegrænsning - hensyn til vejarbejder':
    TrafficChange.SpeedLimitWorkZone,
  'Hastighedsbegrænsning - hensyn til trafikanter':
    TrafficChange.SpeedLimitTrafficSafety,
  SpeedLimitWorkZoneAndTrafficSafety: [
    TrafficChange.SpeedLimitWorkZone,
    TrafficChange.SpeedLimitTrafficSafety,
  ],
  'Hastighedsbegrænsning - hensyn til trafikanter og vejarbejdere': [
    TrafficChange.SpeedLimitWorkZone,
    TrafficChange.SpeedLimitTrafficSafety,
  ],
  'Ubetinget vigepligt i vejkryds':
    TrafficChange.UnconditionalObligationInIntersection,
  'Standsning og Parkering': TrafficChange.NoStoppingAndParking,
  'Påbud om ensrettet færdsel': TrafficChange.OnewayTraffic,
};

export const trafficScopes: Readonly<
  Record<string, TrafficCalmingMeasureScope>
> = {
  Begge: TrafficCalmingMeasureScope.Both,
  // TODO: Passing traffic has no exact enum; OncomingTraffic is a placeholder.
  'Forbipasserende trafik': TrafficCalmingMeasureScope.OncomingTraffic,
  'Bagfrakommende trafik': TrafficCalmingMeasureScope.FollowingTraffic,
};
