import { Injectable } from '@nestjs/common';
import type {
  Administrator,
  CaseWorker,
  Municipality,
} from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

type MunicipalityRow = Pick<
  Municipality,
  'id' | 'name' | 'region' | 'email' | 'phoneNumber'
>;
type CaseWorkerRow = Pick<
  CaseWorker,
  | 'employeeNumber'
  | 'name'
  | 'email'
  | 'phoneNumber'
  | 'municipalityId'
  | 'isSuperUser'
>;
type AdministratorRow = Pick<Administrator, 'uuid' | 'name' | 'email'>;

@Injectable()
export class AdminListsRepository {
  /**
   * Connects administrator list queries to the database.
   * @param prisma - The application database client.
   * @returns Nothing.
   */
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Lists municipalities for the administration dashboard.
   * @returns The selected display fields ordered by name.
   */
  municipalities(): Promise<MunicipalityRow[]> {
    return this.prisma.municipality.findMany({
      select: {
        id: true,
        name: true,
        region: true,
        email: true,
        phoneNumber: true,
      },
      orderBy: { name: 'asc' },
    });
  }

  /**
   * Lists case workers for the administration dashboard.
   * @returns The selected display fields ordered by name.
   */
  caseWorkers(): Promise<CaseWorkerRow[]> {
    return this.prisma.caseWorker.findMany({
      select: {
        employeeNumber: true,
        name: true,
        email: true,
        phoneNumber: true,
        municipalityId: true,
        isSuperUser: true,
      },
      orderBy: { name: 'asc' },
    });
  }

  /**
   * Lists administrators for the administration dashboard.
   * @returns The selected display fields ordered by name.
   */
  administrators(): Promise<AdministratorRow[]> {
    return this.prisma.administrator.findMany({
      select: { uuid: true, name: true, email: true },
      orderBy: { name: 'asc' },
    });
  }
}
