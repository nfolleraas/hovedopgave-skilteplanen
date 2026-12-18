import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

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
  municipalities() {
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
  caseWorkers() {
    return this.prisma.caseWorker.findMany({
      select: {
        employeeNumber: true,
        name: true,
        email: true,
        phoneNumber: true,
        municipalityId: true,
      },
      orderBy: { name: 'asc' },
    });
  }

  /**
   * Lists administrators for the administration dashboard.
   * @returns The selected display fields ordered by name.
   */
  administrators() {
    return this.prisma.administrator.findMany({
      select: { uuid: true, name: true, email: true },
      orderBy: { name: 'asc' },
    });
  }
}
