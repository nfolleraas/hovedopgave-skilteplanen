import { notificationUrl } from './notifications.api.js';

const permitUses = [
  'AsphaltWork',
  'Construction',
  'Renovation',
  'MaterialSpace',
  'StreetFurnitureInstallation',
  'BannerInstallation',
  'SignInstallment',
  'MarketStand',
  'OutdoorServing',
  'WaterDischarge',
  'ProductDisplay',
  'Other',
] as const;

interface Material {
  uuid: string;
  type: string;
  amount: number;
  description: string;
}
interface Area {
  uuid: string;
  roadName: string;
  houseNumberFrom: string | null;
  houseNumberTo: string | null;
  postalCode: string;
  city: string | null;
  alternativeDescription: string | null;
  areaSize: { areaInSquareMeters: number } | null;
}
interface Contact {
  uuid: string;
  name: string;
  phoneNumber: string;
  email: string;
}
export interface AssignedApplication {
  caseNumber: string;
  accessWays: string | null;
  trafficChanges: string[];
  roadUsePermit: {
    startDate: string;
    endDate: string;
    isEvent: boolean;
    usage: (typeof permitUses)[number];
    usageDescription: string | null;
    materials: Material[];
  } | null;
  areas: Area[];
  contactPersons: Contact[];
  documents: { uuid: string; name: string }[];
}

/**
 * Checks for a record before accessing its fields.
 * @param value - Untrusted API value
 * @returns Whether fields can be inspected
 */
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Checks a nullable text field.
 * @param value - Field value
 * @returns Whether the field is text or null
 */
function optionalText(value: unknown): boolean {
  return value === null || typeof value === 'string';
}

/**
 * Checks the display fields of a permit before rendering it.
 * @param data - Parsed response
 * @returns Whether the application has the expected detail fields
 */
function valid(data: unknown): data is AssignedApplication {
  if (
    !record(data) ||
    typeof data.caseNumber !== 'string' ||
    !optionalText(data.accessWays) ||
    !Array.isArray(data.trafficChanges) ||
    !Array.isArray(data.areas) ||
    !Array.isArray(data.documents) ||
    !Array.isArray(data.contactPersons)
  )
    return false;
  for (const change of data.trafficChanges)
    if (typeof change !== 'string') return false;
  for (const file of data.documents)
    if (
      !record(file) ||
      typeof file.uuid !== 'string' ||
      typeof file.name !== 'string'
    )
      return false;
  for (const contact of data.contactPersons)
    if (
      !record(contact) ||
      typeof contact.uuid !== 'string' ||
      typeof contact.name !== 'string' ||
      typeof contact.phoneNumber !== 'string' ||
      typeof contact.email !== 'string'
    )
      return false;
  for (const area of data.areas)
    if (
      !record(area) ||
      typeof area.uuid !== 'string' ||
      typeof area.roadName !== 'string' ||
      typeof area.postalCode !== 'string' ||
      !optionalText(area.city) ||
      !optionalText(area.houseNumberFrom) ||
      !optionalText(area.houseNumberTo) ||
      !optionalText(area.alternativeDescription) ||
      (area.areaSize !== null &&
        (!record(area.areaSize) ||
          !Number.isFinite(area.areaSize.areaInSquareMeters)))
    )
      return false;
  const permit = data.roadUsePermit;
  if (permit === null) return true;
  if (
    !record(permit) ||
    typeof permit.usage !== 'string' ||
    !(permitUses as readonly string[]).includes(permit.usage) ||
    typeof permit.isEvent !== 'boolean' ||
    !optionalText(permit.usageDescription) ||
    !Array.isArray(permit.materials)
  )
    return false;
  for (const date of [permit.startDate, permit.endDate])
    if (typeof date !== 'string' || !Number.isFinite(Date.parse(date)))
      return false;
  for (const material of permit.materials)
    if (
      !record(material) ||
      typeof material.uuid !== 'string' ||
      typeof material.type !== 'string' ||
      !Number.isFinite(material.amount) ||
      typeof material.description !== 'string'
    )
      return false;
  return true;
}

/**
 * Retrieves details for an application accessible through the notification.
 * @param municipalityId - The dashboard municipality
 * @param uuid - The notification granting access
 * @param signal - Cancellation signal for navigation
 * @returns Validated application details or null when unavailable
 */
export async function loadAssignedApplication(
  municipalityId: number | null,
  uuid: string,
  signal: AbortSignal,
): Promise<AssignedApplication | null> {
  const response = await fetch(
    `${notificationUrl(municipalityId)}/${encodeURIComponent(uuid)}/application`,
    { signal, cache: 'no-store' },
  );
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Could not load assigned application');
  const data: unknown = await response.json();
  if (!valid(data)) throw new Error('Invalid application details');
  return data;
}
