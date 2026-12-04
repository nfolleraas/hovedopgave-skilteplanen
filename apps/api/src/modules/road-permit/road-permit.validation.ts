import { BadRequestException, HttpStatus } from '@nestjs/common';
import { TrafficCalmingMeasureType } from '../../generated/prisma/enums.js';
import { validateActorDrafts } from '../actors/actor-draft.validation.js';
import {
  validateAreaDrafts,
  validateAreaEditorDraft,
} from '../areas/area-draft.validation.js';
import { validateDraftDocuments } from '../documents/document-uploads.validation.js';
import type { CreateRoadPermitDto } from './dto/create-road-permit.dto.js';
import type { UpdateRoadPermitDto } from './dto/update-road-permit.dto.js';
import {
  materialTypes,
  trafficChanges,
  trafficScopes,
  usageTypes,
} from './road-permit-options.js';

type Check = (value: unknown, path: string) => void;

/**
 * Rejects invalid input with a field-specific validation error.
 * @param valid - valid
 * @param path - path
 * @param rule - rule
 * @param details - details
 * @returns The operation result
 */
function requireValue(
  valid: unknown,
  path: string,
  rule: string,
  details?: { code: string; index: number },
): asserts valid {
  if (valid) return;
  const message = `${path} ${rule}.`;
  throw new BadRequestException(
    details
      ? {
          statusCode: HttpStatus.BAD_REQUEST,
          error: 'Bad Request',
          message,
          ...details,
        }
      : message,
  );
}

/**
 * Handles string.
 * @param value - value
 * @param path - path
 * @returns The operation result
 */
const string: Check = (value, path) =>
  requireValue(typeof value === 'string', path, 'must be a string');
/**
 * Handles number.
 * @param value - value
 * @param path - path
 * @returns The operation result
 */
const number: Check = (value, path) =>
  requireValue(Number.isFinite(value), path, 'must be a finite number');
/**
 * Handles boolean.
 * @param value - value
 * @param path - path
 * @returns The operation result
 */
const boolean: Check = (value, path) =>
  requireValue(typeof value === 'boolean', path, 'must be a boolean');

/**
 * Allows null values while applying the supplied check to other values.
 * @param check - check
 * @returns The operation result
 */
function nullable(check: Check): Check {
  return (value, path) => {
    if (value !== null) check(value, path);
  };
}

/**
 * Builds a structural check for every member of an input array.
 * @param check - check
 * @returns The operation result
 */
function array(check: Check): Check {
  return (value, path) => {
    requireValue(Array.isArray(value), path, 'must be an array');
    value.forEach((item, index) => {
      check(item, `${path}[${index}]`);
    });
  };
}

/**
 * Builds a structural check for complete or partial request objects.
 * @param fields - fields
 * @param partial - partial
 * @returns The operation result
 */
function object(fields: Record<string, Check>, partial = false): Check {
  return (value, path) => {
    requireValue(
      typeof value === 'object' && value !== null && !Array.isArray(value),
      path || 'body',
      'must be an object',
    );
    for (const [key, check] of Object.entries(fields)) {
      const field = (value as Record<string, unknown>)[key];
      if (field !== undefined || !partial) {
        check(field, path ? `${path}.${key}` : key);
      }
    }
  };
}

const materials = array(
  object({ id: string, type: string, quantity: number, notes: string }),
);
const usageDetails = {
  usage: string,
  startDate: string,
  endDate: string,
  road: string,
  houseNumberFrom: string,
  houseNumberTo: string,
  postalCode: string,
  city: string,
  locationDescription: string,
};
const roadMarking = {
  trafficChanges: array(string),
  accessWays: string,
  trafficPrecautions: array(
    object({
      type: string,
      protectionLevel: string,
      scope: string,
      description: string,
    }),
  ),
};

const draftShape = object(
  {
    areas: validateAreaDrafts,
    areaDraft: validateAreaEditorDraft,
    actors: (value) => validateActorDrafts(value, false),
    documents: validateDraftDocuments,
    applicant: object(
      {
        name: string,
        department: string,
        address1: string,
        address2: string,
        postalCode: string,
        city: string,
        contactPerson: string,
        directPhone: string,
        mobile: string,
        email: string,
        companyPhone: string,
        cvr: string,
      },
      true,
    ),
    applicantId: string,
    caseWorkerId: string,
    confirmed: boolean,
    contactInformation: object(
      { name: string, phone: string, email: string },
      true,
    ),
    title: string,
    municipalityName: nullable(string),
    materials,
    usageDetails: object(usageDetails, true),
    roadMarking: object(roadMarking, true),
    materialDraft: object(
      {
        editingId: nullable(string),
        type: string,
        quantity: string,
        notes: string,
      },
      true,
    ),
  },
  true,
);

const submissionShape = object({
  title: string,
  municipalityName: string,
  materials,
  usageDetails: object(usageDetails),
  roadMarking: object(roadMarking),
  applicant: object({
    name: string,
    department: string,
    address1: string,
    address2: string,
    postalCode: string,
    city: string,
    contactPerson: string,
    directPhone: string,
    mobile: string,
    email: string,
    companyPhone: string,
    cvr: string,
  }),
  confirmed: boolean,
});

/**
 * Checks the saved snapshot structure while allowing incomplete field values.
 * @param value - value
 * @returns The operation result
 */
export function parseRoadPermitDraft(value: unknown): UpdateRoadPermitDto {
  draftShape(value, '');
  const draft = value as UpdateRoadPermitDto;
  if (!draft.roadMarking?.trafficChanges) return draft;

  return {
    ...draft,
    roadMarking: {
      ...draft.roadMarking,
      trafficChanges: [
        ...new Set(
          draft.roadMarking.trafficChanges.flatMap((change) =>
            Object.hasOwn(trafficChanges, change)
              ? trafficChanges[change]
              : change,
          ),
        ),
      ],
    },
  };
}

/**
 * Checks that a date string identifies a real calendar date.
 * @param value - value
 * @returns The operation result
 */
function isDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phonePattern = /^(?:\d{8}|(?:\+|00)[1-9]\d{6,14})$/;
const houseNumberPattern = /^[1-9]\d*[a-zæøå]?$/i;

/**
 * Validates the required road location and optional house-number range.
 * @param usage - usage
 * @returns The operation result
 */
function validateLocation(usage: CreateRoadPermitDto['usageDetails']) {
  requireValue(usage.road.trim(), 'usageDetails.road', 'is required');
  requireValue(
    /^\d{4}$/.test(usage.postalCode.trim()),
    'usageDetails.postalCode',
    'must contain four digits',
  );
  requireValue(usage.city.trim(), 'usageDetails.city', 'is required');

  const from = usage.houseNumberFrom.trim();
  const to = usage.houseNumberTo.trim();
  requireValue(
    !from || houseNumberPattern.test(from),
    'usageDetails.houseNumberFrom',
    'must be a valid house number',
  );
  requireValue(
    !to || houseNumberPattern.test(to),
    'usageDetails.houseNumberTo',
    'must be a valid house number',
  );
  requireValue(
    !to || from,
    'usageDetails.houseNumberFrom',
    'is required when a range end is supplied',
  );
  requireValue(
    !to ||
      from.localeCompare(to, 'da', { numeric: true, sensitivity: 'base' }) <= 0,
    'usageDetails.houseNumberTo',
    'must be on or after the first house number',
  );
}

/**
 * Validates required contact details before submission.
 * @param name - name
 * @param phone - phone
 * @param email - email
 * @param path - path
 * @param phoneField - phone field
 * @returns The operation result
 */
function validateContact(
  name: string,
  phone: string,
  email: string,
  path: string,
  phoneField: string,
) {
  requireValue(name.trim(), `${path}.name`, 'is required');
  requireValue(
    phonePattern.test(phone.replace(/[\s().-]/g, '')),
    `${path}.${phoneField}`,
    'must be a valid phone number',
  );
  requireValue(
    emailPattern.test(email.trim()),
    `${path}.email`,
    'must be a valid email address',
  );
}

/**
 * Coordinates complete permit, actor and document-reference validation.
 * @param value - value
 * @returns The operation result
 */
export function parseRoadPermitSubmission(
  value: unknown,
): CreateRoadPermitDto & { municipalityName: string } {
  submissionShape(value, '');
  const extra = value as CreateRoadPermitDto;
  validateAreaDrafts(extra.areas ?? []);
  validateActorDrafts(extra.actors ?? [], true);
  validateDraftDocuments(extra.documents ?? []);
  for (const field of ['applicantId', 'caseWorkerId'] as const) {
    if (extra[field] !== undefined) {
      string(extra[field], field);
      requireValue(extra[field]?.trim(), field, 'must not be empty');
    }
  }
  const dto = value as CreateRoadPermitDto & { municipalityName: string };
  const { usageDetails: usage, applicant } = dto;
  requireValue(dto.confirmed, 'confirmed', 'must be true');
  requireValue(dto.title.trim(), 'title', 'is required');
  requireValue(dto.municipalityName.trim(), 'municipalityName', 'is required');
  requireValue(
    Object.hasOwn(usageTypes, usage.usage),
    'usageDetails.usage',
    'must be a supported usage',
  );
  requireValue(
    isDate(usage.startDate),
    'usageDetails.startDate',
    'must be a valid date',
  );
  requireValue(
    isDate(usage.endDate),
    'usageDetails.endDate',
    'must be a valid date',
  );
  requireValue(
    usage.endDate >= usage.startDate,
    'usageDetails.endDate',
    'must be on or after the start date',
  );
  validateLocation(usage);
  validateContact(
    applicant.name,
    applicant.companyPhone,
    applicant.email,
    'applicant',
    'companyPhone',
  );

  requireValue(
    dto.materials.length > 0,
    'materials',
    'must contain at least one material',
  );
  dto.materials.forEach((material, index) => {
    const path = `materials[${index}]`;
    requireValue(
      Object.hasOwn(materialTypes, material.type),
      `${path}.type`,
      'must be a supported material',
      { code: 'MATERIAL_UNAVAILABLE', index },
    );
    requireValue(
      Number.isSafeInteger(material.quantity) && material.quantity >= 1,
      `${path}.quantity`,
      'must be a positive whole number',
    );
  });
  dto.roadMarking.trafficChanges.forEach((change, index) => {
    requireValue(
      Object.hasOwn(trafficChanges, change),
      `roadMarking.trafficChanges[${index}]`,
      'must be a supported traffic change',
      { code: 'TRAFFIC_CHANGE_UNAVAILABLE', index },
    );
  });
  requireValue(
    dto.roadMarking.trafficPrecautions.length > 0,
    'roadMarking.trafficPrecautions',
    'must contain at least one traffic measure',
  );
  dto.roadMarking.trafficPrecautions.forEach((measure, index) => {
    const path = `roadMarking.trafficPrecautions[${index}]`;
    requireValue(
      Object.hasOwn(TrafficCalmingMeasureType, measure.type),
      `${path}.type`,
      'must be a supported traffic precaution',
    );
    requireValue(
      Object.hasOwn(trafficScopes, measure.scope),
      `${path}.scope`,
      'must be a supported scope',
    );
  });
  return dto;
}
