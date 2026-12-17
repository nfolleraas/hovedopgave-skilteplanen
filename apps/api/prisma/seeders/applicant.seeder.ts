import type {
  Applicant,
  PrismaClient,
} from '../../src/generated/prisma/client.js';

const mitIdKey = '0f14d45d-cbec-49a4-b666-7805cc4a7cb5';
const cvrNumber = '99674321';

/**
 * Seeds active private and business applicants for sandbox login tests.
 * @param prisma - The shared Prisma client owned by the seed entry point.
 * @returns The private and business applicants available for login testing.
 */
export async function seedApplicants(prisma: PrismaClient): Promise<{
  privateApplicant: Applicant;
  businessApplicant: Applicant;
}> {
  const [privateApplicant, businessApplicant] = await prisma.$transaction([
    prisma.applicant.upsert({
      where: { mitIdKey },
      update: { isActive: true },
      create: {
        name: 'Philip Poulsen (testansøger)',
        type: 'Private',
        email: 'philip.poulsen@example.test',
        phoneNumber: '20112244',
        mitIdKey,
        cvrNumber: null,
        isActive: true,
      },
    }),
    prisma.applicant.upsert({
      where: { cvrNumber },
      update: { isActive: true },
      create: {
        name: 'Testorganisation nr. 99674321',
        type: 'Business',
        email: 'testfirma@example.test',
        phoneNumber: '12345678',
        mitIdKey: null,
        cvrNumber,
        isActive: true,
      },
    }),
  ]);

  return { privateApplicant, businessApplicant };
}
