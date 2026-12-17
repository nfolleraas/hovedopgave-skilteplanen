import { randomInt, randomUUID } from 'node:crypto';
import type { CreateRoadPermitDto } from '../../src/modules/road-permit/dto/create-road-permit.dto.js';

export const roadPermitSubmission: CreateRoadPermitDto = {
  areas: [
    {
      uuid: 'local-area-1',
      roadName: 'Adamsgade',
      roadOwnership: 'Municipality',
      postalCode: '5000',
      houseNumberFrom: '5',
      houseNumberTo: '31',
      roadSection: 'Pavement',
      roadSide: 'Right',
      lengthInMeters: 18,
      widthInMeters: 0.6,
      isManual: false,
    },
  ],
  title: 'Road work',
  municipalityName: 'Odense',
  materials: [{ id: '1', type: 'Container', quantity: 2, notes: 'Waste' }],
  usageDetails: {
    usage: 'Byggearbejde',
    startDate: '2026-11-16',
    endDate: '2026-11-18',
    road: ' Adamsgade ',
    houseNumberFrom: '5',
    houseNumberTo: '31',
    postalCode: '5000',
    city: ' Odense C ',
    locationDescription: 'Along the pavement',
  },
  contactInformation: {
    name: 'Site contact',
    phone: '12345678',
    email: 'site@example.com',
  },
  roadMarking: {
    trafficChanges: [],
    accessWays: '',
    trafficPrecautions: [
      {
        type: 'I',
        protectionLevel: 'Ingen beskyttelsesgrad',
        scope: 'Begge',
        description: 'Ingen foranstaltninger',
      },
    ],
  },
  applicant: {
    name: 'Test applicant',
    department: '',
    address1: 'Testvej 12B',
    address2: '',
    postalCode: '8000',
    city: 'Aarhus C',
    contactPerson: '',
    directPhone: '',
    mobile: '',
    email: `${randomUUID()}@example.com`,
    companyPhone: '87654321',
    cvr: String(randomInt(10000000, 100000000)),
  },
  confirmed: true,
};
