import { Injectable } from '@nestjs/common';
import type { Address, Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class AddressRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Finds the first address matching all supplied fields, or null.
   * @param address - Address fields that must all match
   * @returns The first matching address, or null if none exists
   */
  findMatching(
    address: Prisma.AddressCreateManyInput,
  ): Promise<Address | null> {
    return this.prisma.address.findFirst({ where: address });
  }
  /**
   * Serializes applicant address reuse and excludes municipality-owned addresses.
   * @param address - Normalized address fields
   * @param transaction - Transaction that will connect or create the address
   * @returns The matching address identifier, or null when it must be created
   */
  async findMatchingForApplicant(
    address: Pick<Address, 'street' | 'houseNumber' | 'postalCode' | 'city'>,
    transaction: Prisma.TransactionClient,
  ): Promise<{ uuid: string } | null> {
    const key = JSON.stringify([
      address.street.toLowerCase(),
      address.houseNumber.toLowerCase(),
      address.postalCode,
      address.city.toLowerCase(),
    ]);
    await transaction.$queryRaw`
      SELECT 1 AS locked
      FROM pg_advisory_xact_lock(hashtextextended(${key}, 0))
    `;

    return transaction.address.findFirst({
      where: {
        street: { equals: address.street, mode: 'insensitive' },
        houseNumber: { equals: address.houseNumber, mode: 'insensitive' },
        postalCode: address.postalCode,
        city: { equals: address.city, mode: 'insensitive' },
        municipality: null,
      },
      orderBy: { uuid: 'asc' },
      select: { uuid: true },
    });
  }
}
