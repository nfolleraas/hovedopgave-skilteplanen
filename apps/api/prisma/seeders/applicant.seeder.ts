import type {
  Applicant,
  PrismaClient,
} from '../../src/generated/prisma/client.js';

const defaultPrivateMitidUuid = '0f14d45d-cbec-49a4-b666-7805cc4a7cb5';
const defaultBusinessCvr = '99674321';

/**
 * Seeds active private and business applicants matching configurable sandbox identities.
 * @param prisma - The shared Prisma client owned by the seed entry point.
 * @returns The private and business applicants available for login testing.
 */
export async function seedApplicants(prisma: PrismaClient): Promise<{
  privateApplicant: Applicant;
  businessApplicant: Applicant;
}> {
  const mitIdKey = (
    process.env.SEED_PRIVATE_APPLICANT_MITID_UUID ?? defaultPrivateMitidUuid
  ).trim();
  const cvrNumber = (
    process.env.SEED_BUSINESS_APPLICANT_CVR ?? defaultBusinessCvr
  ).trim();

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      mitIdKey,
    )
  ) {
    throw new Error('SEED_PRIVATE_APPLICANT_MITID_UUID must be a UUID.');
  }
  if (!/^\d{8}$/.test(cvrNumber)) {
    throw new Error(
      'SEED_BUSINESS_APPLICANT_CVR must contain exactly eight digits.',
    );
  }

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
