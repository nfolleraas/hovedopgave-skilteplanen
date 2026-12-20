import { Injectable } from '@nestjs/common';
import type { AuthTransaction } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { claimTransaction } from '../oidc-transaction.repository.js';
import type { TransactionRecord } from '../oidc-transaction.utils.js';
import type { MitidLoginType } from './mitid.types.js';

type CreateAuthTransactionInput = TransactionRecord & {
  loginType: MitidLoginType;
};

@Injectable()
export class AuthTransactionRepository {
  /**
   * Creates the OIDC transaction repository backed by the application Prisma client.
   * @param prisma - The database client used by this repository only.
   */
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Persists one Signicat authorization transaction before redirecting the browser.
   * @param input - The hashed correlation values, PKCE verifier, context, and expiry.
   * @returns The stored authorization transaction.
   */
  create(input: CreateAuthTransactionInput): Promise<AuthTransaction> {
    return this.prisma.authTransaction.create({
      data: { ...input, provider: 'SIGNICAT' },
    });
  }

  /**
   * Atomically marks one unexpired Signicat transaction as consumed.
   * @param stateHash - The SHA-256 hash of the state returned by Signicat.
   * @param consumedAt - The callback processing time used for expiry and consumption.
   * @returns The consumed transaction, or null when it is unknown, expired, or reused.
   */
  consume(
    stateHash: string,
    consumedAt: Date,
  ): Promise<AuthTransaction | null> {
    return claimTransaction(this.prisma, stateHash, consumedAt, {
      provider: 'SIGNICAT',
    });
  }
}
