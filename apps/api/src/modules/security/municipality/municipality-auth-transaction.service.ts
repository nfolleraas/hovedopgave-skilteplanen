import { createHash, randomBytes } from 'node:crypto';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import type { AuthTransaction } from '../../../generated/prisma/client.js';
import type { CreatedMunicipalityAuthTransaction } from './municipality.types.js';
import { MunicipalityAuthTransactionRepository } from './municipality-auth-transaction.repository.js';

const TRANSACTION_TTL_MILLISECONDS = 10 * 60 * 1_000;
const RANDOM_VALUE_BYTE_LENGTH = 32;

@Injectable()
export class MunicipalityAuthTransactionService {
  constructor(
    private readonly repository: MunicipalityAuthTransactionRepository,
  ) {}

  /**
   * Binds the municipality selection into the persisted state hash.
   * @param returnPath - The validated local destination after login.
   * @param municipalityId - The supported municipality selected for login.
   * @returns The authorization state, nonce, and PKCE challenge.
   */
  async create(
    returnPath: string | null,
    municipalityId = 10_017,
  ): Promise<CreatedMunicipalityAuthTransaction> {
    const state = `${municipalityId}.${randomBytes(RANDOM_VALUE_BYTE_LENGTH).toString('base64url')}`;
    const nonce = randomBytes(RANDOM_VALUE_BYTE_LENGTH).toString('base64url');
    const pkceVerifier = randomBytes(RANDOM_VALUE_BYTE_LENGTH).toString(
      'base64url',
    );

    await this.repository.create({
      stateHash: hashValue(state),
      nonceHash: hashValue(nonce),
      pkceVerifier,
      returnPath,
      expiresAt: new Date(Date.now() + TRANSACTION_TTL_MILLISECONDS),
    });

    return {
      state,
      nonce,
      codeChallenge: createHash('sha256')
        .update(pkceVerifier)
        .digest('base64url'),
    };
  }

  /**
   * Consumes a valid municipal login state exactly once.
   * @param state - The untrusted returned state.
   * @returns The stored authentication transaction.
   */
  async consume(state: unknown): Promise<AuthTransaction> {
    if (typeof state !== 'string' || state.length === 0) {
      throw invalidTransaction();
    }

    const transaction = await this.repository.consume(
      hashValue(state),
      new Date(),
    );

    if (!transaction) {
      throw invalidTransaction();
    }

    return transaction;
  }
}

/**
 * Hashes authentication state with SHA-256.
 * @param value - The value to hash.
 * @returns The hexadecimal hash.
 */
function hashValue(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/**
 * Creates the public error for an invalid authentication transaction.
 * @returns The unauthorized transaction error.
 */
function invalidTransaction(): UnauthorizedException {
  return new UnauthorizedException('Invalid or expired login transaction.');
}
