import { Injectable } from '@nestjs/common';
import type { AuthTransaction } from '../../../generated/prisma/client.js';
import {
  type CreatedAuthTransaction,
  consumeTransaction,
  prepareTransaction,
} from '../oidc-transaction.utils.js';
import { AuthTransactionRepository } from './auth-transaction.repository.js';
import type { MitidLoginType } from './mitid.types.js';

@Injectable()
export class AuthTransactionService {
  /**
   * Creates the service that generates and consumes OIDC correlation values.
   * @param repository - The persistence boundary for one-time transactions.
   */
  constructor(private readonly repository: AuthTransactionRepository) {}

  /**
   * Creates a short-lived Signicat transaction with random state, nonce, and PKCE.
   * @param loginType - The server-selected private or business login context.
   * @param returnPath - The validated local path to retain across authentication.
   * @returns The raw redirect values while persisting only state and nonce hashes.
   */
  async create(
    loginType: MitidLoginType,
    returnPath: string | null,
  ): Promise<CreatedAuthTransaction> {
    const { redirect, record } = prepareTransaction(returnPath);
    await this.repository.create({ ...record, loginType });
    return redirect;
  }

  /**
   * Consumes exactly one transaction matching an untrusted callback state value.
   * @param state - The state query value returned to the callback.
   * @returns The valid transaction containing its original login context and PKCE verifier.
   * @throws UnauthorizedException when state is missing, unknown, expired, or reused.
   */
  consume(state: unknown): Promise<AuthTransaction> {
    return consumeTransaction(this.repository, state);
  }
}
