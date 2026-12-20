import { Injectable } from '@nestjs/common';
import type { AuthTransaction } from '../../../generated/prisma/client.js';
import {
  type CreatedAuthTransaction,
  consumeTransaction,
  prepareTransaction,
} from '../oidc-transaction.utils.js';
import { MunicipalityAuthTransactionRepository } from './municipality-auth-transaction.repository.js';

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
    municipalityId: number,
  ): Promise<CreatedAuthTransaction> {
    const { redirect, record } = prepareTransaction(
      returnPath,
      `${municipalityId}.`,
    );
    await this.repository.create(record);
    return redirect;
  }

  /**
   * Consumes a valid municipal login state exactly once.
   * @param state - The untrusted returned state.
   * @returns The stored authentication transaction.
   */
  consume(state: unknown): Promise<AuthTransaction> {
    return consumeTransaction(this.repository, state);
  }
}
