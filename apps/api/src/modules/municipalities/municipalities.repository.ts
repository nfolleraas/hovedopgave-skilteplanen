import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateMunicipalityDto } from './dto/create-municipality.dto.js';
import { UpdateMunicipalityDto } from './dto/update-municipality.dto.js';

export type MunicipalityWithAddress = Prisma.MunicipalityGetPayload<{
  include: { address: true };
}>;

type ChangedMunicipalityField = 'email' | 'phoneNumber' | 'address';

interface MunicipalityUpdateResult {
  municipality: MunicipalityWithAddress;
  changedFields: ChangedMunicipalityField[];
}

/**
 * Serializes municipality writes so subsequent reads see prior commits.
 * @param tx - Active read-committed transaction.
 */
async function lockMunicipalityWrites(
  tx: Prisma.TransactionClient,
): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('municipality:write'))`;
}

/**
 * Rejects an email address already used by another municipality.
 * @param tx - Transaction holding the municipality write lock.
 * @param email - Address to check, regardless of letter case.
 * @param municipalityId - Municipality to exclude when updating an address.
 */
async function ensureEmailAvailable(
  tx: Prisma.TransactionClient,
  email: string,
  municipalityId?: number,
): Promise<void> {
  const duplicate = await tx.municipality.findFirst({
    where: {
      ...(municipalityId === undefined ? {} : { id: { not: municipalityId } }),
      email: { equals: email, mode: 'insensitive' },
    },
    select: { id: true },
  });
  if (duplicate) {
    throw new ConflictException({
      code: 'emailInUse',
      message:
        'Den angivne e-mailadresse kan ikke bruges. Indtast en anden e-mailadresse.',
    });
  }
}

@Injectable()
export class MunicipalitiesRepository {
  /**
   * Uses the shared Prisma service that manages the database connection.
   */
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Looks up a municipality and includes its address.
   *
   * @returns The municipality, or null when the ID does not exist.
   */
  findById(id: number): Promise<MunicipalityWithAddress | null> {
    return this.prisma.municipality.findUnique({
      where: { id },
      include: { address: true },
    });
  }

  /**
   * Rejects duplicate names and emails before saving the municipality and address.
   * @param data - Validated values for the new municipality.
   * @returns The new municipality with its address.
   */
  create(data: CreateMunicipalityDto): Promise<MunicipalityWithAddress> {
    return this.prisma.$transaction(
      async (tx) => {
        await lockMunicipalityWrites(tx);

        const [duplicate] = await tx.$queryRaw<{ id: number }[]>`
          SELECT id
          FROM "Municipality"
          WHERE regexp_replace(
            regexp_replace(lower(normalize(btrim(name))), ' +', ' ', 'g'),
            ' kommune$', ''
          ) = regexp_replace(
            regexp_replace(lower(normalize(btrim(${data.name}))), ' +', ' ', 'g'),
            ' kommune$', ''
          )
          LIMIT 1
        `;
        if (duplicate) {
          throw new ConflictException({
            code: 'nameInUse',
            message: 'Der findes allerede en kommune med det navn.',
          });
        }

        await ensureEmailAvailable(tx, data.email);

        return tx.municipality.create({
          data: {
            name: data.name,
            region: data.region,
            email: data.email,
            phoneNumber: data.phoneNumber,
            address: {
              create: {
                street: data.address.street,
                houseNumber: data.address.houseNumber,
                postalCode: data.address.postalCode,
                city: data.address.city,
              },
            },
          },
          include: { address: true },
        });
      },
      { isolationLevel: 'ReadCommitted' },
    );
  }

  /**
   * Compares and saves the editable fields in the same transaction so the
   * returned field names describe the saved update.
   */
  update(
    id: number,
    data: UpdateMunicipalityDto,
  ): Promise<MunicipalityUpdateResult> {
    return this.prisma.$transaction(
      async (tx) => {
        await lockMunicipalityWrites(tx);
        const current = await tx.municipality.findUnique({
          where: { id },
          include: { address: true },
        });
        if (!current) {
          throw new NotFoundException('Kommunen blev ikke fundet');
        }

        const emailChanged = current.email !== data.email;
        const phoneChanged = current.phoneNumber !== data.phoneNumber;
        const addressChanged =
          current.address.street !== data.address.street ||
          current.address.houseNumber !== data.address.houseNumber ||
          current.address.postalCode !== data.address.postalCode ||
          current.address.city !== data.address.city;

        const changedFields: ChangedMunicipalityField[] = [];
        if (emailChanged) changedFields.push('email');
        if (phoneChanged) changedFields.push('phoneNumber');
        if (addressChanged) changedFields.push('address');
        if (changedFields.length === 0) {
          return { municipality: current, changedFields };
        }

        if (emailChanged) await ensureEmailAvailable(tx, data.email, id);
        if (phoneChanged) {
          const duplicate = await tx.municipality.findFirst({
            where: { id: { not: id }, phoneNumber: data.phoneNumber },
            select: { id: true },
          });
          if (duplicate) {
            throw new ConflictException({
              code: 'phoneNumberInUse',
              message: 'Telefonnummeret bruges allerede af en anden kommune',
            });
          }
        }

        const municipality = await tx.municipality.update({
          where: { id },
          data: {
            email: emailChanged ? data.email : undefined,
            phoneNumber: phoneChanged ? data.phoneNumber : undefined,
            address: addressChanged
              ? {
                  update: {
                    street: data.address.street,
                    houseNumber: data.address.houseNumber,
                    postalCode: data.address.postalCode,
                    city: data.address.city,
                  },
                }
              : undefined,
          },
          include: { address: true },
        });
        return { municipality, changedFields };
      },
      { isolationLevel: 'ReadCommitted' },
    );
  }
}
