import { developmentApplicantId } from '../../src/common/development-applicant.js';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import {
  ApplicantType,
  ApplicationType,
  Status,
  Usage,
} from '../../src/generated/prisma/enums.js';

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
     * Creates missing fixtures and refreshes only the creation dates of existing applications.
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

            await tx.application.upsert({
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
                  ? { roadPermitDraft: { title } }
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
            });
          }
        }
      }
    },
  );
}
