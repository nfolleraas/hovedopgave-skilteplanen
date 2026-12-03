// Enum values the web app shares with the API. They mirror the enums in
// apps/api/prisma/enums/enums.prisma and must be updated by hand when the
// schema changes, because the web app must not import code from the API.
// Each enum is a value and a type with the same name, like a Prisma enum.

export const ApplicationType = {
  ExcavationPermit: 'ExcavationPermit',
  RoadUsePermit: 'RoadUsePermit',
  RoadUsePermitEvent: 'RoadUsePermitEvent',
} as const;
export type ApplicationType =
  (typeof ApplicationType)[keyof typeof ApplicationType];

export const Direction = {
  Along: 'Along',
  Across: 'Across',
} as const;
export type Direction = (typeof Direction)[keyof typeof Direction];

export const RoadOwnership = {
  Private: 'Private',
  Municipality: 'Municipality',
} as const;
export type RoadOwnership = (typeof RoadOwnership)[keyof typeof RoadOwnership];

export const RoadSection = {
  Lane: 'Lane',
  EmergencyLane: 'EmergencyLane',
  BikeLane: 'BikeLane',
  Pavement: 'Pavement',
  Roundabout: 'Roundabout',
  RoadVerge: 'RoadVerge',
  Other: 'Other',
} as const;
export type RoadSection = (typeof RoadSection)[keyof typeof RoadSection];

export const RoadSide = {
  Left: 'Left',
  Right: 'Right',
  Both: 'Both',
  Middle: 'Middle',
} as const;
export type RoadSide = (typeof RoadSide)[keyof typeof RoadSide];

export const Status = {
  Draft: 'Draft',
  InProgress: 'InProgress',
  Approved: 'Approved',
  Rejected: 'Rejected',
  ChangeRequired: 'ChangeRequired',
} as const;
export type Status = (typeof Status)[keyof typeof Status];

export const Availability = {
  Day: 'Day',
  Evening: 'Evening',
  Night: 'Night',
  AllDay: 'AllDay',
} as const;
export type Availability = (typeof Availability)[keyof typeof Availability];
