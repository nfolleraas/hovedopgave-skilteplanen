import type {
  CaseWorker,
  PrismaClient,
} from '../../src/generated/prisma/client.js';
import { ApplicationType, Status } from '../../src/generated/prisma/enums.js';

const examples = [
  {
    caseNumber: '2026-0012',
    title: 'Stillads på Vestergade',
    date: '2026-12-16T09:05:00+01:00',
    message: 'Kan vi udvide stilladset med to meter mod nord?',
    isRead: false,
  },
  {
    caseNumber: '2026-0011',
    title: 'Container på Havnegade',
    date: '2026-12-16T08:42:00+01:00',
    isRead: false,
  },
  {
    caseNumber: '2026-0008',
    title: 'Afspærring på Torvet',
    date: '2026-12-15T14:20:00+01:00',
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
 * @returns Nothing
 */
export async function seedDemoNotifications(
  prisma: PrismaClient,
  worker: CaseWorker,
  applicantId: string,
): Promise<void> {
  await prisma.$transaction(
    /**
     * Seeds new cases atomically and preserves existing cases and read states.
     * @param tx - The active database transaction
     * @returns Nothing
     */
    async (tx): Promise<void> => {
      for (const { caseNumber, title, date, message, isRead } of examples) {
        const created = await tx.application.createMany({
          skipDuplicates: true,
          data: {
            caseNumber,
            title,
            applicantReference: `Demo-${caseNumber}`,
            type: ApplicationType.RoadUsePermit,
            status: message ? Status.InProgress : Status.Draft,
            applicantId,
            caseWorkerId: worker.employeeNumber,
            municipalityId: worker.municipalityId,
          },
        });
        if (!created.count) continue;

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
      }
    },
  );
}
