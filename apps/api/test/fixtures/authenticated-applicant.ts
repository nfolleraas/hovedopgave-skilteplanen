import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { PrismaService } from '../../src/modules/prisma/prisma.service.js';
import { JwtService } from '../../src/modules/security/jwt/jwt.service.js';

export interface AuthenticatedApplicantFixture {
  applicantId: string;
  municipalityId: number;
  municipalityName: string;
  cookie: string;
  cleanup: () => Promise<void>;
}

/**
 * Creates an isolated applicant and municipality for authenticated database tests.
 * @param app - The initialized API application containing Prisma and JWT services.
 * @returns The fixture identifiers, signed cookie, and cleanup operation.
 */
export async function createAuthenticatedApplicant(
  app: INestApplication,
): Promise<AuthenticatedApplicantFixture> {
  const prisma = app.get(PrismaService);
  const applicantId = randomUUID();
  const municipalityName = `Test-${applicantId}`;
  const municipality = await prisma.municipality.create({
    data: {
      name: municipalityName,
      region: 'Test',
      email: 'test@example.com',
      phoneNumber: '12345678',
      address: {
        create: {
          street: 'Test',
          houseNumber: '1',
          postalCode: '5000',
          city: 'Test',
        },
      },
    },
  });
  const municipalityId = municipality.id;
  await prisma.applicant.create({
    data: {
      uuid: applicantId,
      name: 'Test applicant',
      type: 'Private',
      mitIdKey: applicantId,
      email: `test-${applicantId}@example.com`,
      phoneNumber: '12345678',
    },
  });
  const cookie = `sk_access=${app.get(JwtService).createAccessToken({ subject: applicantId, actor: 'APPLICANT' })}`;
  return {
    applicantId,
    municipalityId,
    municipalityName,
    cookie,
    /**
     * Deletes only the applicant and related records created by this fixture.
     * @returns A promise resolving when fixture cleanup completes.
     */
    async cleanup(): Promise<void> {
      const applications = await prisma.application.findMany({
        where: { applicantId },
        select: { caseNumber: true },
      });
      const applicationIds = applications.map(
        /**
         * Reads an application identifier for fixture cleanup.
         * @param application - The fixture application record.
         * @returns The application identifier.
         */
        (application) => application.caseNumber,
      );
      await prisma.material.deleteMany({
        where: { roadUsePermitId: { in: applicationIds } },
      });
      await prisma.trafficCalmingMeasure.deleteMany({
        where: { applicationId: { in: applicationIds } },
      });
      await prisma.area.deleteMany({
        where: { applicationId: { in: applicationIds } },
      });
      const actors = await prisma.actor.findMany({
        where: { applications: { some: { applicantId } } },
        select: { uuid: true, addressId: true },
      });
      await prisma.contactPerson.deleteMany({
        where: { applicationId: { in: applicationIds } },
      });
      for (const actor of actors) {
        await prisma.actor.delete({ where: { uuid: actor.uuid } });
        await prisma.address.delete({ where: { uuid: actor.addressId } });
      }
      await prisma.application.deleteMany({ where: { applicantId } });
      await prisma.applicant.delete({ where: { uuid: applicantId } });
      await prisma.municipality.delete({ where: { id: municipalityId } });
      await prisma.address.delete({ where: { uuid: municipality.addressId } });
    },
  };
}
