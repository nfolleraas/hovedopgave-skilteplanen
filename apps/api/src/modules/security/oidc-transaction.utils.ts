import { createHash, randomBytes } from 'node:crypto';
import { UnauthorizedException } from '@nestjs/common';
import type { AuthTransaction } from '../../generated/prisma/client.js';

const TRANSACTION_TTL_MILLISECONDS = 10 * 60 * 1_000;
const RANDOM_VALUE_BYTE_LENGTH = 32;

export type CreatedAuthTransaction = {
  state: string;
  nonce: string;
  codeChallenge: string;
};

export type TransactionRecord = Pick<
  AuthTransaction,
  'stateHash' | 'nonceHash' | 'pkceVerifier' | 'returnPath' | 'expiresAt'
>;

interface TransactionConsumer {
  /**
   * Claims an unused transaction for the expected provider.
   * @param stateHash - The digest of the returned state.
   * @param consumedAt - The time used to check expiry and record consumption.
   * @returns The claimed transaction or null when unavailable.
   */
  consume(stateHash: string, consumedAt: Date): Promise<AuthTransaction | null>;
}

/**
 * Separates the browser redirect values from the stored OIDC transaction.
 * @param returnPath - The validated local destination after login.
 * @param statePrefix - Provider context included in the hash of the full state.
 * @returns The redirect parameters and the record to persist before redirecting.
 */
export function prepareTransaction(
  returnPath: string | null,
  statePrefix = '',
): { redirect: CreatedAuthTransaction; record: TransactionRecord } {
  const state = statePrefix + randomValue();
  const nonce = randomValue();
  const pkceVerifier = randomValue();
  return {
    redirect: {
      state,
      nonce,
      codeChallenge: createHash('sha256')
        .update(pkceVerifier)
        .digest('base64url'),
    },
    record: {
      stateHash: hashValue(state),
      nonceHash: hashValue(nonce),
      pkceVerifier,
      returnPath,
      expiresAt: new Date(Date.now() + TRANSACTION_TTL_MILLISECONDS),
    },
  };
}

/**
 * Rejects invalid callback state without revealing why a claim failed.
 * @param repository - The repository scoped to the expected provider.
 * @param state - The untrusted callback state.
 * @returns The transaction claimed by this callback.
 */
export async function consumeTransaction(
  repository: TransactionConsumer,
  state: unknown,
): Promise<AuthTransaction> {
  if (typeof state === 'string' && state.length > 0) {
    const transaction = await repository.consume(hashValue(state), new Date());
    if (transaction) return transaction;
  }
  throw new UnauthorizedException('Invalid or expired login transaction.');
}

/**
 * Generates an independent URL-safe value for an OIDC request.
 * @returns The encoded random bytes.
 */
function randomValue(): string {
  return randomBytes(RANDOM_VALUE_BYTE_LENGTH).toString('base64url');
}

/**
 * Hashes an OIDC correlation value for persistence and lookup.
 * @param value - The raw state or nonce.
 * @returns The hexadecimal SHA-256 digest.
 */
function hashValue(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}
