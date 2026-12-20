import { Injectable } from '@nestjs/common';
import type { AuthTransaction } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { claimTransaction } from '../oidc-transaction.repository.js';
import type { TransactionRecord } from '../oidc-transaction.utils.js';

@Injectable()
export class MunicipalityAuthTransactionRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Stores the municipal OIDC transaction before redirecting the browser.
   * @param input - The hashed state, nonce, PKCE verifier, return path, and expiry.
   * @returns The persisted municipal authentication transaction.
   */
  create(input: TransactionRecord): Promise<AuthTransaction> {
    return this.prisma.authTransaction.create({
      data: { ...input, provider: 'KEYCLOAK', loginType: 'MUNICIPALITY' },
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
    return claimTransaction(this.prisma, stateHash, consumedAt, {
      provider: 'KEYCLOAK',
      loginType: 'MUNICIPALITY',
    });
  }
}
