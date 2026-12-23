import type {
  CaseWorker,
  PrismaClient,
} from '../../src/generated/prisma/client.js';
import { ApplicationType, Status } from '../../src/generated/prisma/enums.js';

interface NotificationExample {
  caseNumber: string;
  street: string;
  house: string;
  material: 'Scaffolding' | 'Container' | 'Tent';
  description: string;
  contact: string;
  days: number;
  size: number;
  title: string;
  date: string;
  message?: string;
  reply?: string;
  isRead: boolean;
}

export const notificationExamples: readonly NotificationExample[] = [
  {
    caseNumber: '2026-0012-ODENSE001',
    street: 'Vestergade',
    house: '14',
    material: 'Scaffolding',
    description: 'Facadestillads langs bygningen',
    contact: 'Maja Holm',
    days: 21,
    size: 24,
    title: 'Stillads på Vestergade',
    date: '2026-12-16T09:05:00+01:00',
    reply: 'Kan du oplyse, hvor bredt stilladset bliver mod nord?',
    message: 'Kan vi udvide stilladset med to meter mod nord?',
    isRead: false,
  },
  {
    caseNumber: '2026-0011-ODENSE001',
    street: 'Havnegade',
    house: '8',
    material: 'Container',
    description: 'Lukket container til byggeaffald',
    contact: 'Jonas Lund',
    days: 7,
    size: 15,
    title: 'Container på Havnegade',
    date: '2026-12-16T08:42:00+01:00',
    isRead: false,
  },
  {
    caseNumber: '2026-0008-ODENSE001',
    street: 'Torvet',
    house: '3',
    material: 'Tent',
    description: 'Markedstelt med fri passage langs butikkerne',
    contact: 'Sara Dahl',
    days: 2,
    size: 30,
    title: 'Afspærring på Torvet',
    date: '2026-12-15T14:20:00+01:00',
    reply: 'Tak for ændringen. Vi har modtaget den nye tegning.',
    message:
      'Vi har flyttet afspærringen, så der er fri passage til butikkerne.',
    isRead: true,
  },
];

/**
 * Creates dashboard examples through the normal notification triggers.
 * @param prisma - The development database client
 * @param worker - The demo caseworker and their municipality
 * @param applicantId - The seeded applicant identifier
 * @param examples - Cases to seed, defaulting to the dashboard examples
 * @returns Nothing
 */
export async function seedDemoNotifications(
  prisma: PrismaClient,
  worker: Pick<CaseWorker, 'employeeNumber' | 'municipalityId'>,
  applicantId: string,
  examples: readonly NotificationExample[] = notificationExamples,
): Promise<void> {
  await prisma.$transaction(
    /**
     * Seeds new cases atomically and preserves existing cases and read states.
     * @param tx - The active database transaction
     * @returns Nothing
     */
    async (tx): Promise<void> => {
      for (const example of examples) {
        const {
          caseNumber,
          title,
          date,
          isRead,
          street,
          house,
          material,
          description,
          contact,
          days,
          size,
        } = example;
        const message = example.message;
        const isEvent = material === 'Tent';
        const created = await tx.application.createMany({
          skipDuplicates: true,
          data: {
            caseNumber,
            title,
            applicantReference: `Demo-${caseNumber}`,
            type: isEvent
              ? ApplicationType.RoadUsePermitEvent
              : ApplicationType.RoadUsePermit,
            status: message ? Status.InProgress : Status.ChangeRequired,
            applicantId,
            caseWorkerId: worker.employeeNumber,
            municipalityId: worker.municipalityId,
          },
        });
        const demo = await tx.application.findFirst({
          where: {
            caseNumber,
            applicantId,
            applicantReference: `Demo-${caseNumber}`,
            caseWorkerId: worker.employeeNumber,
            municipalityId: worker.municipalityId,
            roadUsePermit: null,
            areas: { none: {} },
            contactPersons: { none: {} },
            actors: { none: {} },
          },
          select: { caseNumber: true },
        });
        if (demo) {
          const startDate = new Date('2027-01-11T00:00:00Z');
          const endDate = new Date(startDate.getTime() + (days - 1) * 86400000);
          const email = `kontakt-${caseNumber}@example.test`;
          const phoneNumber = '00000000';
          const actor = await tx.actor.create({
            data: {
              name: isEvent ? 'Demo Marked' : 'Demo Byg',
              role: 'Contractor',
              email,
              phoneNumber,
              address: {
                create: {
                  street,
                  houseNumber: house,
                  city: 'Odense C',
                  postalCode: '5000',
                },
              },
              applications: { connect: { caseNumber } },
            },
          });
          await tx.application.update({
            where: { caseNumber },
            data: {
              type: isEvent
                ? ApplicationType.RoadUsePermitEvent
                : ApplicationType.RoadUsePermit,
              roadUsePermit: {
                create: {
                  applicationId: caseNumber,
                  isEvent,
                  startDate,
                  endDate,
                  eventStart: startDate,
                  eventEnd: endDate,
                  usage: isEvent ? 'Other' : 'Construction',
                  materials: {
                    create: { type: material, amount: 1, description },
                  },
                },
              },
              areas: {
                create: {
                  roadName: street,
                  houseNumberFrom: house,
                  postalCode: '5000',
                  city: 'Odense C',
                  isManual: true,
                  areaSize: {
                    create: {
                      lengthInMeters: size / 3,
                      widthInMeters: 3,
                      areaInSquareMeters: size,
                    },
                  },
                },
              },
              contactPersons: {
                create: {
                  name: contact,
                  actorId: actor.uuid,
                  email,
                  phoneNumber,
                  availability: 'Day',
                },
              },
            },
          });
        }
        if (created.count) {
          if (message) {
            await tx.feedback.create({
              data: {
                applicationId: caseNumber,
                category: 'Besked',
                message,
                IsRead: isRead,
              },
            });
          } else {
            await tx.application.update({
              where: { caseNumber },
              data: { status: Status.InProgress },
            });
          }

          const result = await tx.notification.updateMany({
            where: {
              applicationId: caseNumber,
              caseWorkerId: worker.employeeNumber,
            },
            data: { date: new Date(date), isRead },
          });
          if (result.count !== 1) {
            throw new Error(
              `Expected one notification for demo case ${caseNumber}. Check database migrations.`,
            );
          }
        } else {
          // Only complete untouched examples from the earlier caseworker seed.
          const existing = await tx.application.findFirst({
            where: {
              caseNumber,
              applicantId,
              title,
              applicantReference: `Demo-${caseNumber}`,
              caseWorkerId: worker.employeeNumber,
              municipalityId: worker.municipalityId,
              status: Status.InProgress,
              notifications: {
                some: { caseWorkerId: worker.employeeNumber },
                none: { applicantId },
              },
              feedbacks: { none: { caseWorkerId: { not: null } } },
            },
            select: { caseNumber: true },
          });
          if (!existing) continue;
        }
        if (example.reply) {
          await tx.feedback.create({
            data: {
              caseWorkerId: worker.employeeNumber,
              applicationId: caseNumber,
              category: 'Besked',
              message: example.reply,
            },
          });
        } else if (!message) {
          await tx.application.update({
            where: { caseNumber },
            data: { status: Status.Approved },
          });
        }
        await tx.notification.updateMany({
          where: { applicationId: caseNumber, applicantId },
          data: { date: new Date(date), isRead },
        });
      }
    },
  );
}
