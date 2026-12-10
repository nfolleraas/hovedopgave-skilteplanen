import { Injectable } from '@nestjs/common';
import type { AuthTransaction } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';

type CreateMunicipalityAuthTransactionInput = {
  stateHash: string;
  nonceHash: string;
  pkceVerifier: string;
  returnPath: string | null;
  expiresAt: Date;
};

@Injectable()
export class MunicipalityAuthTransactionRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Stores the municipal OIDC transaction before redirecting the browser.
   * @param input - The hashed state, nonce, PKCE verifier, return path, and expiry.
   * @returns The persisted municipal authentication transaction.
   */
  create(
    input: CreateMunicipalityAuthTransactionInput,
  ): Promise<AuthTransaction> {
    return this.prisma.authTransaction.create({
      data: {
        provider: 'KEYCLOAK',
        loginType: 'MUNICIPALITY',
        stateHash: input.stateHash,
        nonceHash: input.nonceHash,
        pkceVerifier: input.pkceVerifier,
        returnPath: input.returnPath,
        expiresAt: input.expiresAt,
      },
    });
  }

  /**
   * Atomically consumes an unexpired municipal authentication transaction.
   * @param stateHash - The hash of the state returned by the provider.
   * @param consumedAt - The time used to check expiry and mark consumption.
   * @returns The consumed transaction, or null when unknown, expired, or reused.
   */
  consume(
    stateHash: string,
    consumedAt: Date,
  ): Promise<AuthTransaction | null> {
    return this.prisma.$transaction(
      /**
       * Claims and reads a municipal login transaction without allowing reuse.
       * @param transaction - The active Prisma transaction client.
       * @returns The claimed transaction, or null when it cannot be consumed.
       */
      async (transaction) => {
        const consumption = await transaction.authTransaction.updateMany({
          where: {
            stateHash,
            provider: 'KEYCLOAK',
            loginType: 'MUNICIPALITY',
            consumedAt: null,
            expiresAt: { gt: consumedAt },
          },
          data: { consumedAt },
        });

        if (consumption.count !== 1) {
          return null;
        }

        return transaction.authTransaction.findUniqueOrThrow({
          where: { stateHash },
        });
      },
    );
  }
}
