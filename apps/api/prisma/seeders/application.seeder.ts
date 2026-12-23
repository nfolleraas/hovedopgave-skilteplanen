import type {
  Applicant,
  CaseWorker,
  Prisma,
  PrismaClient,
} from '../../src/generated/prisma/client.js';
import {
  ActorRole,
  ApplicationType,
  Availability,
  DocumentType,
  MaterialType,
  RoadOwnership,
  RoadSection,
  RoadSide,
  SignPlanType,
  Status,
  TrafficCalmingMeasureScope,
  TrafficCalmingMeasureType,
  TrafficChange,
  Usage,
} from '../../src/generated/prisma/enums.js';
import { metadataOnlyDocumentKeyPrefix } from '../../src/modules/documents/document-file-url.js';
import { readDocumentUploads } from '../../src/modules/documents/document-uploads.validation.js';
import { parseRoadPermitDraft } from '../../src/modules/road-permit/road-permit.validation.js';

const demoArea = {
  roadName: 'Vestergade',
  roadOwnership: RoadOwnership.Municipality,
  houseNumberFrom: '10',
  houseNumberTo: '14',
  isManual: true,
};
const demoAreaDetail = {
  roadSection: RoadSection.Pavement,
  roadSide: RoadSide.Right,
};
const demoAreaSize = { lengthInMeters: 8, widthInMeters: 3 };
const demoLocations = [
  {
    municipalityId: 10_017,
    municipalityName: 'Odense',
    postalCode: '5000',
    city: 'Odense C',
  },
  {
    municipalityId: 10_025,
    municipalityName: 'Aarhus',
    postalCode: '8000',
    city: 'Aarhus C',
  },
] as const;
type DemoLocation = (typeof demoLocations)[number];

const demoActor = {
  role: ActorRole.Contractor,
  name: 'Demo Entreprise',
  cvrNumber: '12345678',
  phoneNumber: '12345678',
  email: 'entreprise@example.test',
};
const demoContact = {
  name: 'Anna Eksempel',
  phoneNumber: '12345679',
  email: 'anna@example.test',
  availability: Availability.Day,
};
const demoMaterial = {
  type: MaterialType.Scaffolding,
  amount: 1,
  description: 'Facadestillads til renovering.',
};
const demoMeasure = {
  type: TrafficCalmingMeasureType.B,
  protectionLevel: '1',
  description: 'Fortovet afspærres langs stilladset.',
};
const demoTrafficChanges = [TrafficChange.NoStoppingAndParking];
const demoAccessWays = 'Fodgængere henvises til fortovet på modsatte side.';

/**
 * Attaches a metadata-only demo sign plan without contacting object storage.
 * @param tx - The transaction that owns the application write
 * @param options - The application case number, current status, and fixture date
 * @returns A promise that resolves when the demo attachment is saved
 */
async function seedDemoSignPlan(
  tx: Prisma.TransactionClient,
  {
    caseNumber,
    status,
    date,
  }: { caseNumber: string; status: Status; date: Date },
): Promise<void> {
  const uuid = caseNumber;
  const reference = {
    uuid,
    applicationId: caseNumber,
    name: 'Demo-skilteplan.pdf',
    documentType: DocumentType.SignPlan,
    url: '',
    date: date.toISOString(),
  };
  const r2ObjectKey = `${metadataOnlyDocumentKeyPrefix}${caseNumber}/demo-skilteplan.pdf`;
  const signPlan = { signPlanType: SignPlanType.AttachSpecificMarkingPlan };

  if (status !== Status.Draft) {
    await tx.document.upsert({
      where: { uuid },
      update: { name: reference.name, url: reference.url, r2ObjectKey },
      create: {
        ...reference,
        date,
        r2ObjectKey,
        signPlan: { create: signPlan },
      },
    });
    return;
  }

  const application = await tx.application.findUniqueOrThrow({
    where: { caseNumber },
    select: { roadPermitDraft: true, documentUploads: true },
  });
  const draft = parseRoadPermitDraft(application.roadPermitDraft ?? {});
  const documents = draft.documents ?? [];
  const uploads = readDocumentUploads(application.documentUploads);
  const documentIndex = documents.findIndex(
    /**
     * Matches the deterministic fixture identifier.
     * @param document - A reference in the draft
     * @returns Whether this is the seeded sign plan
     */
    (document) => document.uuid === uuid,
  );
  const uploadIndex = uploads.findIndex(
    /**
     * Matches the receipt for the seeded sign plan.
     * @param upload - A receipt on the draft application
     * @returns Whether this receipt belongs to the fixture
     */
    (upload) => upload.uuid === uuid,
  );
  documents[documentIndex === -1 ? documents.length : documentIndex] =
    reference;
  uploads[uploadIndex === -1 ? uploads.length : uploadIndex] = {
    uuid,
    name: reference.name,
    documentType: reference.documentType,
    r2ObjectKey,
    date: reference.date,
    // The metadata receipt is finalized without a stored file.
    completed: true,
    deleting: false,
    saved: true,
    cleanupAfter: null,
    signPlan,
  };
  await tx.application.update({
    where: { caseNumber },
    data: {
      roadPermitDraft: JSON.parse(JSON.stringify({ ...draft, documents })),
      documentUploads: JSON.parse(JSON.stringify(uploads)),
    },
  });
}

/**
 * Builds the form snapshot that the road-use draft editor loads.
 * @param options - The application identity, applicant, location, and permit dates
 * @returns The populated demo draft
 */
function createDemoDraft({
  title,
  caseNumber,
  applicant,
  location,
  startDate,
  endDate,
}: {
  title: string;
  caseNumber: string;
  applicant: Applicant;
  location: DemoLocation;
  startDate: Date;
  endDate: Date;
}): Prisma.InputJsonObject {
  const { city, municipalityName, postalCode } = location;
  return {
    title,
    municipalityName,
    applicant: {
      name: applicant.name,
      email: applicant.email,
      address1: `${demoArea.roadName} ${demoArea.houseNumberFrom}`,
      postalCode,
      city,
      companyPhone: applicant.phoneNumber,
    },
    usageDetails: {
      usage: 'Byggearbejde',
      startDate: startDate.toISOString().slice(0, 10),
      endDate: endDate.toISOString().slice(0, 10),
      road: demoArea.roadName,
      postalCode,
      city,
      houseNumberFrom: demoArea.houseNumberFrom,
      houseNumberTo: demoArea.houseNumberTo,
    },
    areas: [
      {
        uuid: caseNumber,
        ...demoArea,
        postalCode,
        ...demoAreaDetail,
        ...demoAreaSize,
      },
    ],
    actors: [
      {
        uuid: caseNumber,
        ...demoActor,
        address: {
          street: demoArea.roadName,
          houseNumber: demoArea.houseNumberFrom,
          postalCode,
          city,
        },
        contactPersons: [demoContact],
      },
    ],
    materials: [
      {
        id: caseNumber,
        type: demoMaterial.type,
        quantity: demoMaterial.amount,
        notes: demoMaterial.description,
      },
    ],
    roadMarking: {
      trafficChanges: demoTrafficChanges,
      accessWays: demoAccessWays,
      trafficPrecautions: [{ ...demoMeasure, scope: 'Begge' }],
    },
  };
}

/**
 * Populates missing detail sections on a submitted demo application.
 * @param tx - The transaction that owns the application write
 * @param caseNumber - The submitted demo application identifier
 * @param location - The seeded municipality and address locality
 * @returns A promise that resolves when the missing details are saved
 */
async function seedSubmittedDetails(
  tx: Prisma.TransactionClient,
  caseNumber: string,
  location: DemoLocation,
): Promise<void> {
  const { city, postalCode } = location;
  const application = await tx.application.findUniqueOrThrow({
    where: { caseNumber },
    select: {
      trafficChanges: true,
      accessWays: true,
      _count: {
        select: { areas: true, actors: true, trafficCalmingMeasures: true },
      },
      roadUsePermit: { select: { _count: { select: { materials: true } } } },
    },
  });
  if (!application.roadUsePermit) return;

  await tx.application.update({
    where: { caseNumber },
    data: {
      areas: application._count.areas
        ? undefined
        : {
            create: {
              ...demoArea,
              postalCode,
              city,
              areaDetail: { create: demoAreaDetail },
              areaSize: {
                create: {
                  ...demoAreaSize,
                  areaInSquareMeters:
                    demoAreaSize.lengthInMeters * demoAreaSize.widthInMeters,
                },
              },
            },
          },
      actors: application._count.actors
        ? undefined
        : {
            create: {
              ...demoActor,
              address: {
                create: {
                  street: demoArea.roadName,
                  houseNumber: demoArea.houseNumberFrom,
                  postalCode,
                  city,
                },
              },
              contactPersons: {
                create: {
                  ...demoContact,
                  application: { connect: { caseNumber } },
                },
              },
            },
          },
      trafficChanges: application.trafficChanges.length
        ? undefined
        : demoTrafficChanges,
      accessWays: application.accessWays ?? demoAccessWays,
      trafficCalmingMeasures: application._count.trafficCalmingMeasures
        ? undefined
        : {
            create: { ...demoMeasure, scope: TrafficCalmingMeasureScope.Both },
          },
      roadUsePermit: application.roadUsePermit._count.materials
        ? undefined
        : { update: { materials: { create: demoMaterial } } },
    },
  });
}

/**
 * Seeds road-use applications for both Signicat accounts across both municipalities.
 * @param prisma - The development database client
 * @param caseWorkers - Caseworkers linked to the standard Keycloak login flow
 * @param options - The authenticated sandbox applicants
 * @returns A promise that resolves when the demo applications are seeded
 */
export async function seedDemoApplications(
  prisma: PrismaClient,
  caseWorkers: CaseWorker[],
  {
    privateApplicant,
    businessApplicant,
  }: { privateApplicant: Applicant; businessApplicant: Applicant },
): Promise<void> {
  const assignments = demoLocations.map(
    /**
     * Collects the authenticated caseworkers for one fixture municipality.
     * @param location - The municipality that owns the cases
     * @returns The location and its seeded caseworkers
     */
    (location) => {
      const workers = caseWorkers.filter(
        /**
         * Matches a login account to its municipality.
         * @param worker - The seeded caseworker
         * @returns Whether this worker belongs to the fixture municipality
         */
        (worker) => worker.municipalityId === location.municipalityId,
      );
      if (!workers.length) {
        throw new Error(
          `No caseworkers were seeded for ${location.municipalityName}.`,
        );
      }
      return { location, workers };
    },
  );
  const demoApplicants = [privateApplicant, businessApplicant];
  const statuses = [
    Status.Draft,
    Status.InProgress,
    Status.Approved,
    Status.Rejected,
    Status.ChangeRequired,
  ];

  await prisma.$transaction(
    /**
     * Creates demo applications and backfills their missing details.
     * @param tx - The transaction client
     * @returns A promise that resolves when all fixtures have been saved
     */
    async (tx) => {
      for (const [applicantIndex, applicant] of demoApplicants.entries()) {
        // Give the private applicant a second set of cases.
        const examples =
          applicant.uuid === privateApplicant.uuid ? [1, 2, 11, 12] : [1, 2];
        for (const [statusIndex, status] of statuses.entries()) {
          for (const example of examples) {
            const number = statusIndex * 2 + example;
            const locationIndex = (example - 1) % assignments.length;
            const { location, workers } = assignments[locationIndex];
            const worker =
              workers[(statusIndex + applicantIndex) % workers.length];
            const assignment = {
              municipalityId: location.municipalityId,
              caseWorkerId:
                status === Status.Draft ? null : worker.employeeNumber,
            };
            // Use a separate range for Aarhus so reruns do not move existing Odense cases.
            const caseSuffix = number + locationIndex * 20;
            const caseNumber = `${applicant.uuid.slice(0, -2)}${String(caseSuffix).padStart(2, '0')}`;
            const title = `${applicant.name} – vejbrug ${number}`;
            const createdAt = new Date(
              number <= 10
                ? Date.UTC(2026, 8, number * 7 + applicantIndex)
                : Date.UTC(2026, 11, number - 10),
            );
            const startDate = new Date(Date.UTC(2027, 0, number));
            const endDate = new Date(Date.UTC(2027, 0, number + 1));
            const roadPermitDraft = createDemoDraft({
              title,
              caseNumber,
              applicant,
              location,
              startDate,
              endDate,
            });

            const application = await tx.application.upsert({
              where: { caseNumber },
              update: { createdAt },
              create: {
                caseNumber,
                createdAt,
                title,
                applicantReference: `Demo ${number}`,
                applicantId: applicant.uuid,
                ...assignment,
                type: ApplicationType.RoadUsePermit,
                status,
                ...(status === Status.Draft
                  ? { roadPermitDraft }
                  : {
                      roadUsePermit: {
                        create: {
                          applicationId: caseNumber,
                          isEvent: false,
                          startDate,
                          endDate,
                          eventStart: startDate,
                          eventEnd: endDate,
                          usage: Usage.Construction,
                        },
                      },
                    }),
              },
              select: { status: true },
            });

            if (application.status === Status.Draft) {
              await tx.application.updateMany({
                where: {
                  caseNumber,
                  roadPermitDraft: { equals: { title } },
                },
                data: { roadPermitDraft },
              });
            } else {
              await seedSubmittedDetails(tx, caseNumber, location);
            }
            await seedDemoSignPlan(tx, {
              caseNumber,
              status: application.status,
              date: createdAt,
            });
          }
        }
      }
    },
  );
}
