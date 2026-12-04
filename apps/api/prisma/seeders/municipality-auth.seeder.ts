import type { PrismaClient } from '../../src/generated/prisma/client.js';

const authenticationMunicipalities = [
  {
    municipalityId: 10_017,
    issuer: 'http://localhost:8080/realms/odense-municipality',
    employeeNumber: 'ODENSE-ANNA-001',
    subject: '11111111-1111-4111-8111-111111111111',
    name: 'Anna Jensen',
    email: 'anna@example.test',
  },
  {
    municipalityId: 10_025,
    issuer: 'http://localhost:8080/realms/aarhus-municipality',
    employeeNumber: 'AARHUS-JOERGEN-001',
    subject: '11111111-1111-5111-9111-111111111111',
    name: 'Jørgen Hansen',
    email: 'joergen@example.test',
  },
];

const keycloakOnlyPasswordHash = 'KEYCLOAK_AUTHENTICATION_ONLY';

/**
 * Seeds the fictional Odense and Aarhus case-worker identities.
 * @param prisma - The shared Prisma client owned by the seed entry point.
 * @returns The seeded municipality authentication records.
 */
export async function seedMunicipalityAuthentication(prisma: PrismaClient) {
  const results = [];
  for (const account of authenticationMunicipalities) {
    const municipality = await prisma.municipality.findUnique({
      where: { id: account.municipalityId },
    });

    if (!municipality) {
      throw new Error(
        `Seeded municipality ${account.municipalityId} was not found.`,
      );
    }

    const caseWorker = await prisma.caseWorker.upsert({
      where: { employeeNumber: account.employeeNumber },
      update: {
        name: account.name,
        email: account.email,
        phoneNumber: '20112233',
        isSuperUser: false,
        municipalityId: municipality.id,
      },
      create: {
        employeeNumber: account.employeeNumber,
        name: account.name,
        email: account.email,
        passwordHash: keycloakOnlyPasswordHash,
        phoneNumber: '20112233',
        isSuperUser: false,
        municipalityId: municipality.id,
      },
    });

    const provider = await prisma.municipalityAuthProvider.upsert({
      where: {
        provider_issuer_municipalityClaim: {
          provider: 'KEYCLOAK',
          issuer: account.issuer,
          municipalityClaim: String(account.municipalityId),
        },
      },
      update: { municipalityId: municipality.id },
      create: {
        municipalityId: municipality.id,
        provider: 'KEYCLOAK',
        issuer: account.issuer,
        municipalityClaim: String(account.municipalityId),
      },
    });

    const externalIdentity = await prisma.caseWorkerExternalIdentity.upsert({
      where: {
        municipalityProviderId_subject: {
          municipalityProviderId: provider.uuid,
          subject: account.subject,
        },
      },
      update: { employeeNumber: caseWorker.employeeNumber },
      create: {
        employeeNumber: caseWorker.employeeNumber,
        municipalityProviderId: provider.uuid,
        subject: account.subject,
      },
    });

    results.push({ municipality, caseWorker, provider, externalIdentity });
  }
  return results;
}
