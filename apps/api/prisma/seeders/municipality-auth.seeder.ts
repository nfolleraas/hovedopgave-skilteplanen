import type { PrismaClient } from '../../src/generated/prisma/client.js';

const odenseMunicipalityId = 10_017;
const odenseMunicipalityClaim = '10017';
const odenseKeycloakIssuer = 'http://localhost:8080/realms/odense-municipality';
const annaEmployeeNumber = 'ODENSE-ANNA-001';
const annaKeycloakSubject = '11111111-1111-4111-8111-111111111111';

const keycloakOnlyPasswordHash = 'KEYCLOAK_AUTHENTICATION_ONLY';

/**
 * Seeds the application-side identity records required for Anna's fictional
 * Keycloak case-worker login.
 * @param prisma - The shared Prisma client owned by the seed entry point.
 * @returns The seeded municipality, case worker, provider, and identity link.
 */
export async function seedMunicipalityAuthentication(prisma: PrismaClient) {
  const municipality = await prisma.municipality.findUnique({
    where: { id: odenseMunicipalityId },
  });

  if (!municipality) {
    throw new Error(
      `Seeded Odense municipality ${odenseMunicipalityId} was not found.`,
    );
  }

  const caseWorker = await prisma.caseWorker.upsert({
    where: { employeeNumber: annaEmployeeNumber },
    update: {
      name: 'Anna Jensen',
      email: 'anna@example.test',
      phoneNumber: '20112233',
      isSuperUser: false,
      municipalityId: municipality.id,
    },
    create: {
      employeeNumber: annaEmployeeNumber,
      name: 'Anna Jensen',
      email: 'anna@example.test',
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
        issuer: odenseKeycloakIssuer,
        municipalityClaim: odenseMunicipalityClaim,
      },
    },
    update: { municipalityId: municipality.id },
    create: {
      municipalityId: municipality.id,
      provider: 'KEYCLOAK',
      issuer: odenseKeycloakIssuer,
      municipalityClaim: odenseMunicipalityClaim,
    },
  });

  const externalIdentity = await prisma.caseWorkerExternalIdentity.upsert({
    where: {
      municipalityProviderId_subject: {
        municipalityProviderId: provider.uuid,
        subject: annaKeycloakSubject,
      },
    },
    update: { employeeNumber: caseWorker.employeeNumber },
    create: {
      employeeNumber: caseWorker.employeeNumber,
      municipalityProviderId: provider.uuid,
      subject: annaKeycloakSubject,
    },
  });

  return { municipality, caseWorker, provider, externalIdentity };
}
