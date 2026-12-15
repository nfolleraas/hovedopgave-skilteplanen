import type {
  CaseWorker,
  PrismaClient,
} from '../../src/generated/prisma/client.js';

const municipalities = [
  {
    municipalityId: 10_017,
    realm: 'odense-municipality',
    caseWorkers: [
      {
        employeeNumber: 'ODENSE-ANNA-001',
        subject: '11111111-1111-4111-8111-111111111111',
        name: 'Anna Jensen',
        email: 'anna@example.test',
        phoneNumber: '20112233',
        isSuperUser: false,
      },
      {
        employeeNumber: 'ODENSE001',
        subject: '33333333-3333-4333-8333-333333333333',
        name: 'Superbruger Odense',
        email: 'superbruger@example.test',
        phoneNumber: '12345678',
        isSuperUser: true,
      },
    ],
  },
  {
    municipalityId: 10_025,
    realm: 'aarhus-municipality',
    caseWorkers: [
      {
        employeeNumber: 'AARHUS-JOERGEN-001',
        subject: '11111111-1111-5111-9111-111111111111',
        name: 'Jørgen Hansen',
        email: 'joergen@example.test',
        phoneNumber: '20112233',
        isSuperUser: false,
      },
      {
        employeeNumber: 'AARHUS001',
        subject: '33333333-3333-5333-9333-333333333333',
        name: 'Superbruger Aarhus',
        email: 'superbruger@example.test',
        phoneNumber: '12345678',
        isSuperUser: true,
      },
    ],
  },
];

/**
 * Seeds municipal case workers and their Keycloak identity links.
 * @param prisma - The shared Prisma client owned by the seed entry point
 * @returns The seeded case workers
 */
export async function seedCaseWorkers(
  prisma: PrismaClient,
): Promise<CaseWorker[]> {
  const issuerUrl = process.env.KEYCLOAK_ISSUER_URL || 'http://localhost:8080';
  const results: CaseWorker[] = [];
  for (const account of municipalities) {
    const municipality = await prisma.municipality.findUnique({
      where: { id: account.municipalityId },
    });

    if (!municipality) {
      throw new Error(
        `Seeded municipality ${account.municipalityId} was not found.`,
      );
    }

    const providerData = {
      provider: 'KEYCLOAK' as const,
      municipalityId: municipality.id,
      municipalityClaim: String(municipality.id),
    };
    const issuer = new URL(`/realms/${account.realm}`, issuerUrl).toString();
    const provider = await prisma.municipalityAuthProvider.upsert({
      where: { municipalityId_provider_municipalityClaim: providerData },
      update: { issuer },
      create: { ...providerData, issuer },
    });

    for (const { subject, ...details } of account.caseWorkers) {
      const data = { ...details, municipalityId: municipality.id };
      const caseWorker = await prisma.caseWorker.upsert({
        where: { employeeNumber: details.employeeNumber },
        update: data,
        create: data,
      });

      await prisma.caseWorkerExternalIdentity.upsert({
        where: {
          municipalityProviderId_subject: {
            municipalityProviderId: provider.uuid,
            subject,
          },
        },
        update: { employeeNumber: caseWorker.employeeNumber },
        create: {
          employeeNumber: caseWorker.employeeNumber,
          municipalityProviderId: provider.uuid,
          subject,
        },
      });
      results.push(caseWorker);
    }
  }
  return results;
}
