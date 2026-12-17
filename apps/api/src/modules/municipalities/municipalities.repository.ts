import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { MunicipalityManager } from '../security/authorization/authorization.types.js';
import { CreateMunicipalityDto } from './dto/create-municipality.dto.js';
import type { MunicipalityAddressDto } from './dto/municipality-address.dto.js';
import { UpdateMunicipalityDto } from './dto/update-municipality.dto.js';

export type MunicipalityWithAddress = Prisma.MunicipalityGetPayload<{
  include: { address: true };
}>;

export type MunicipalityChoice = Pick<MunicipalityWithAddress, 'id' | 'name'>;

type ChangedMunicipalityField = 'email' | 'phoneNumber' | 'address';

interface MunicipalityUpdateResult {
  municipality: MunicipalityWithAddress;
  changedFields: ChangedMunicipalityField[];
}

/**
 * Compares the editable parts of two addresses.
 * @param current - The persisted address
 * @param submitted - The submitted address, if the caller changed it
 * @returns Whether the submitted address differs
 */
function differsFromAddress(
  current: MunicipalityWithAddress['address'],
  submitted: UpdateMunicipalityDto['address'],
): boolean {
  return (
    submitted !== undefined &&
    (current.street !== submitted.street ||
      current.houseNumber !== submitted.houseNumber ||
      current.postalCode !== submitted.postalCode ||
      current.city !== submitted.city)
  );
}

/**
 * Serializes municipality writes so subsequent reads see prior commits.
 * @param tx - Active read-committed transaction.
 * @returns A promise that resolves after acquiring the lock
 */
async function lockMunicipalityWrites(
  tx: Prisma.TransactionClient,
): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('municipality:write'))`;
}

/**
 * Rejects addresses already used by another municipality within the write lock.
 * @param tx - The active municipality transaction
 * @param address - The submitted street address
 * @param municipalityId - The municipality to exclude during an update
 * @returns A promise that resolves if the address is available
 */
async function requireAvailableAddress(
  tx: Prisma.TransactionClient,
  address: MunicipalityAddressDto,
  municipalityId?: number,
): Promise<void> {
  const [duplicate] = await tx.$queryRaw<{ id: number }[]>`
    SELECT m.id
    FROM "Municipality" m
    JOIN "Address" a ON a.uuid = m."addressId"
    WHERE m.id IS DISTINCT FROM ${municipalityId ?? null}::integer
      AND lower(normalize(btrim(a.street))) =
          lower(normalize(btrim(${address.street})))
      AND lower(normalize(btrim(a."houseNumber"))) =
          lower(normalize(btrim(${address.houseNumber})))
      AND a."postalCode" = ${address.postalCode}
      AND lower(normalize(btrim(a.city))) =
          lower(normalize(btrim(${address.city})))
    LIMIT 1
  `;

  if (duplicate) {
    throw new ConflictException({
      code: 'addressInUse',
      message:
        'Adressen bruges allerede af en anden kommune. Vælg en anden adresse.',
    });
  }
}

@Injectable()
export class MunicipalitiesRepository {
  /**
   * Uses the shared Prisma service that manages the database connection.
   * @param prisma - The shared database client
   * @returns Nothing
   */
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Looks up a municipality and includes its address.
   * @returns The municipality, or null when the ID does not exist.
   * @param id - The municipality identifier
   */
  findById(id: number): Promise<MunicipalityWithAddress | null> {
    return this.prisma.municipality.findUnique({
      where: { id },
      include: { address: true },
    });
  }

  /**
   * Reads the identifiers and names of configured municipalities.
   * @returns The municipality choices
   */
  findAll(): Promise<MunicipalityChoice[]> {
    return this.prisma.municipality.findMany({
      select: { id: true, name: true },
    });
  }

  /**
   * Checks whether a municipality is configured with the supplied name.
   * @param name - The municipality name
   * @returns Whether the exact name exists
   */
  async exists(name: string): Promise<boolean> {
    return (await this.prisma.municipality.count({ where: { name } })) > 0;
  }

  /**
   * Rejects duplicate municipality names, emails and addresses before saving.
   * @param data - Validated values for the new municipality.
   * @returns The new municipality with its address.
   */
  create(data: CreateMunicipalityDto): Promise<MunicipalityWithAddress> {
    return this.prisma.$transaction(
      /**
       * Checks existing municipalities before writing the new record.
       * @param tx - The active database transaction
       * @returns The new municipality with its address
       */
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

        const duplicateEmail = await tx.municipality.findFirst({
          where: { email: { equals: data.email, mode: 'insensitive' } },
          select: { id: true },
        });
        if (duplicateEmail) {
          throw new ConflictException({
            code: 'emailInUse',
            message: 'E-mailadressen er allerede i brug',
          });
        }

        await requireAvailableAddress(tx, data.address);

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
   * @param id - The municipality identifier
   * @param data - The submitted changes
   * @param manager - The authenticated administrator or municipal superuser.
   * @returns The updated municipality and the changed field names
   */
  update(
    id: number,
    data: UpdateMunicipalityDto,
    manager: MunicipalityManager,
  ): Promise<MunicipalityUpdateResult> {
    return this.prisma.$transaction(
      /**
       * Saves contact and address changes and detects conflicting contact details.
       * @param tx - The active database transaction
       * @returns The saved municipality and changed field names
       */
      async (tx) => {
        await lockMunicipalityWrites(tx);
        // Match the lock order used when changing caseworker roles.
        await tx.$executeRaw`SELECT id FROM "Municipality"
          WHERE id = ${id} FOR NO KEY UPDATE`;
        if (typeof manager !== 'string') {
          if (
            manager.municipalityId !== id ||
            !(await tx.administrator.findUnique({
              where: { uuid: manager.administratorId },
              select: { uuid: true },
            }))
          )
            throw new ForbiddenException();
        } else {
          const [actor] = await tx.$queryRaw<
            { isSuperUser: boolean; municipalityId: number }[]
          >`SELECT "isSuperUser", "municipalityId" FROM "CaseWorker"
          WHERE "employeeNumber" = ${manager} FOR SHARE`;
          if (!actor?.isSuperUser) {
            throw new ForbiddenException('Superuser access is required');
          }
          if (actor.municipalityId !== id) {
            throw new NotFoundException('Kommunen blev ikke fundet');
          }
        }
        const current = await tx.municipality.findUnique({
          where: { id },
          include: { address: true },
        });
        if (!current) {
          throw new NotFoundException('Kommunen blev ikke fundet');
        }

        const email = data.email !== current.email ? data.email : undefined;
        const phoneNumber =
          data.phoneNumber !== current.phoneNumber
            ? data.phoneNumber
            : undefined;
        const { address } = data;
        const addressChanged = differsFromAddress(current.address, address);
        const { expected } = data;
        if (
          expected &&
          ((email !== undefined && current.email !== expected.email) ||
            (phoneNumber !== undefined &&
              current.phoneNumber !== expected.phoneNumber) ||
            (addressChanged &&
              differsFromAddress(current.address, expected.address)))
        ) {
          throw new ConflictException({
            code: 'staleMunicipality',
            message: 'En anden har ændret de samme kommuneoplysninger.',
          });
        }

        const changedFields: ChangedMunicipalityField[] = [];
        if (email !== undefined) changedFields.push('email');
        if (phoneNumber !== undefined) changedFields.push('phoneNumber');
        if (addressChanged) changedFields.push('address');
        if (changedFields.length === 0) {
          return { municipality: current, changedFields };
        }

        if (email !== undefined || phoneNumber !== undefined) {
          const duplicate = await tx.municipality.findFirst({
            where: {
              id: { not: id },
              OR: [
                ...(email !== undefined
                  ? [
                      {
                        email: {
                          equals: email,
                          mode: 'insensitive' as const,
                        },
                      },
                    ]
                  : []),
                ...(phoneNumber !== undefined ? [{ phoneNumber }] : []),
              ],
            },
            select: { email: true, phoneNumber: true },
          });
          if (duplicate) {
            const emailInUse =
              email !== undefined &&
              duplicate.email.toLowerCase() === email.toLowerCase();
            throw new ConflictException({
              code: emailInUse ? 'emailInUse' : 'phoneNumberInUse',
              message: emailInUse
                ? 'E-mailadressen bruges allerede af en anden kommune'
                : 'Telefonnummeret bruges allerede af en anden kommune',
            });
          }
        }

        if (addressChanged && address) {
          await requireAvailableAddress(tx, address, id);
        }

        const municipality = await tx.municipality.update({
          where: { id },
          data: {
            email,
            phoneNumber,
            address: addressChanged ? { update: address } : undefined,
          },
          include: { address: true },
        });
        return { municipality, changedFields };
      },
      { isolationLevel: 'ReadCommitted' },
    );
  }
}
