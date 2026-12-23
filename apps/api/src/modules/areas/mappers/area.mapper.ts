import type {
  Direction,
  RoadOwnership,
  RoadSection,
  RoadSide,
} from '../../../generated/prisma/enums.js';
import type {
  AreaDetailModel,
  AreaModel,
  AreaSizeModel,
} from '../../../generated/prisma/models.js';

export type AreaWithRelations = AreaModel & {
  areaDetail: AreaDetailModel | null;
  areaSize: AreaSizeModel | null;
};

/** Flat area shape returned by the API. */
export interface AreaResponse {
  uuid: string;
  applicationId: string;
  roadName: string;
  roadOwnership: RoadOwnership | null;
  postalCode: string;
  city: string | null;
  houseNumberFrom: string | null;
  houseNumberTo: string | null;
  alternativeDescription: string | null;
  isManual: boolean;
  roadSection: RoadSection | null;
  roadSectionDescription: string | null;
  roadSide: RoadSide | null;
  direction: Direction | null;
  lengthInMeters: number | null;
  widthInMeters: number | null;
  depthInMeters: number | null;
  areaInSquareMeters: number | null;
}

/**
 * Maps a stored area with its detail and size records to the flat API shape.
 * Missing detail or size values become null.
 * @param area - The stored area with its relations
 * @returns The area as returned by the API
 */
export function toAreaResponse(area: AreaWithRelations): AreaResponse {
  return {
    uuid: area.uuid,
    applicationId: area.applicationId,
    roadName: area.roadName,
    roadOwnership: area.roadOwnership,
    postalCode: area.postalCode,
    city: area.city,
    houseNumberFrom: area.houseNumberFrom,
    houseNumberTo: area.houseNumberTo,
    alternativeDescription: area.alternativeDescription,
    isManual: area.isManual,
    roadSection: area.areaDetail?.roadSection ?? null,
    roadSectionDescription: area.areaDetail?.roadSectionDescription ?? null,
    roadSide: area.areaDetail?.roadSide ?? null,
    direction: area.areaDetail?.direction ?? null,
    lengthInMeters: area.areaSize?.lengthInMeters ?? null,
    widthInMeters: area.areaSize?.widthInMeters ?? null,
    depthInMeters: area.areaSize?.depthInMeters ?? null,
    areaInSquareMeters: area.areaSize?.areaInSquareMeters ?? null,
  };
}
