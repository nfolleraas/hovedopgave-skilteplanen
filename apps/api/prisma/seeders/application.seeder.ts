import { developmentApplicantId } from '../../src/common/development-applicant.js';
import type {
  Prisma,
  PrismaClient,
} from '../../src/generated/prisma/client.js';
import {
  ActorRole,
  ApplicantType,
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
import { readDocumentUploads } from '../../src/modules/documents/document-uploads.validation.js';
import { parseRoadPermitDraft } from '../../src/modules/road-permit/road-permit.validation.js';

const demoApplicants = [
  {
    uuid: developmentApplicantId,
    name: 'Testansøger',
    email: 'road-permit-applicant@example.test',
  },
  {
    uuid: 'bca7108d-d4dd-4fef-a9c9-a90eb60abc83',
    name: 'Testansøger 2',
    email: 'road-permit-applicant-2@example.test',
  },
];

const demoArea = {
  roadName: 'Vestergade',
  roadOwnership: RoadOwnership.Municipality,
  postalCode: '5000',
  houseNumberFrom: '10',
  houseNumberTo: '14',
  isManual: true,
};
const demoAreaDetail = {
  roadSection: RoadSection.Pavement,
  roadSide: RoadSide.Right,
};
const demoAreaSize = { lengthInMeters: 8, widthInMeters: 3 };
const demoAddress = {
  street: 'Vestergade',
  houseNumber: '10',
  postalCode: '5000',
  city: 'Odense C',
};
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
    url: `/api/documents/uploads/${uuid}/file?applicationId=${encodeURIComponent(caseNumber)}`,
    date: date.toISOString(),
  };
  const r2ObjectKey = `seed-placeholder/${caseNumber}/demo-skilteplan.pdf`;
  const signPlan = { signPlanType: SignPlanType.AttachSpecificMarkingPlan };

  if (status !== Status.Draft) {
    await tx.document.upsert({
      where: { uuid },
      update: { name: reference.name, r2ObjectKey },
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
 * @param options - The title, application identifier, applicant, and permit dates
 * @returns The populated demo draft
 */
function createDemoDraft({
  title,
  caseNumber,
  applicant,
  startDate,
  endDate,
}: {
  title: string;
  caseNumber: string;
  applicant: (typeof demoApplicants)[number];
  startDate: Date;
  endDate: Date;
}): Prisma.InputJsonObject {
  return {
    title,
    municipalityName: 'Demokommune',
    applicant: {
      name: applicant.name,
      email: applicant.email,
      address1: `${demoAddress.street} ${demoAddress.houseNumber}`,
      postalCode: demoAddress.postalCode,
      city: demoAddress.city,
      companyPhone: demoContact.phoneNumber,
    },
    usageDetails: {
      usage: 'Byggearbejde',
      startDate: startDate.toISOString().slice(0, 10),
      endDate: endDate.toISOString().slice(0, 10),
      road: demoArea.roadName,
      postalCode: demoArea.postalCode,
      city: demoAddress.city,
      houseNumberFrom: demoArea.houseNumberFrom,
      houseNumberTo: demoArea.houseNumberTo,
    },
    areas: [
      { uuid: caseNumber, ...demoArea, ...demoAreaDetail, ...demoAreaSize },
    ],
    actors: [
      {
        uuid: caseNumber,
        ...demoActor,
        address: demoAddress,
        contactPerson: demoContact,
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
 * @returns A promise that resolves when the missing details are saved
 */
async function seedSubmittedDetails(
  tx: Prisma.TransactionClient,
  caseNumber: string,
): Promise<void> {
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
              city: demoAddress.city,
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
              address: { create: demoAddress },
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
 * Seeds 20 road-use applications for the default applicant and 10 for the second.
 * @param prisma - The development database client
 * @param municipalityId - The demo municipality identifier
 * @param employeeNumber - The demo caseworker identifier
 * @returns A promise that resolves when the demo applications are seeded
 */
export async function seedDemoApplications(
  prisma: PrismaClient,
  municipalityId: number,
  employeeNumber: string,
): Promise<void> {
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
        await tx.applicant.upsert({
          where: { uuid: applicant.uuid },
          update: {},
          create: {
            ...applicant,
            type: ApplicantType.Private,
            phoneNumber: '00000000',
          },
        });

        // Add a second set for the default applicant without renumbering cases 1–10.
        const examples =
          applicant.uuid === developmentApplicantId ? [1, 2, 11, 12] : [1, 2];
        for (const [statusIndex, status] of statuses.entries()) {
          for (const example of examples) {
            const number = statusIndex * 2 + example;
            const caseNumber = `${applicant.uuid.slice(0, -2)}${String(number).padStart(2, '0')}`;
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
                municipalityId,
                type: ApplicationType.RoadUsePermit,
                status,
                ...(status === Status.Draft
                  ? { roadPermitDraft }
                  : {
                      caseWorkerId: employeeNumber,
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
              await seedSubmittedDetails(tx, caseNumber);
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
